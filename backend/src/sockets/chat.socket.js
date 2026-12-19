import { Server } from "socket.io";
import mongoose from "mongoose";
import User from "../models/user.model.js";
import Conversation from "../models/conversation.model.js";
import Course from "../models/course.model.js";
import Enrollment from "../models/enrollment.model.js";
import { verifyAccessToken } from "../utils/jwt.js";

let io = null;

const allowedRoles = ["instructor", "student"];
const userRoom = (userId) => `chat:user:${String(userId)}`;

const TYPING_TIMEOUT = 3000;
const TYPING_INTERVAL = 500;
const PRESENCE_INTERVAL = 300;

// ============================================================
// ONLINE STATUS
// ============================================================

const isOnline = (userId) => {
  return Boolean(io?.sockets.adapter.rooms.get(userRoom(userId))?.size);
};

// ============================================================
// AUTHENTICATION
// ============================================================

const authenticateSocket = async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;

    if (!token || typeof token !== "string") {
      return next(new Error("UNAUTHORIZED"));
    }

    const payload = verifyAccessToken(token);

    const user = await User.findById(payload.sub).select("_id role status").lean();

    if (!user || user.status !== "active" || !allowedRoles.includes(user.role)) {
      return next(new Error("FORBIDDEN"));
    }

    socket.data.userId = String(user._id);
    socket.data.role = user.role;
    socket.data.expiresAt = payload.exp * 1000;

    next();
  } catch {
    next(new Error("UNAUTHORIZED"));
  }
};

// ============================================================
// CHECK CHAT PERMISSION
// ============================================================

const getAllowedPartner = async (conversationId, userId) => {
  if (typeof conversationId !== "string" || !mongoose.isValidObjectId(conversationId)) return null;

  const conversation = await Conversation.findOne({
    _id: conversationId,
    participants: userId,
    status: "active",
  }).select("participants").lean();

  if (!conversation || conversation.participants.length !== 2) return null;

  const participants = await User.find({
    _id: { $in: conversation.participants },
    status: "active",
    role: { $in: allowedRoles },
  }).select("_id role status").lean();

  if (participants.length !== 2) return null;

  const currentUser = participants.find((item) => String(item._id) === String(userId));
  const otherUser = participants.find((item) => String(item._id) !== String(userId));

  if (!currentUser || !otherUser || currentUser.role === otherUser.role) return null;

  const student = participants.find((item) => item.role === "student");
  const instructor = participants.find((item) => item.role === "instructor");

  if (!student || !instructor) return null;

  // Kiểm tra học viên có đăng ký khóa học của giảng viên.
  const courseIds = await Course.distinct("_id", { instructor: instructor._id });

  if (!courseIds.length) return null;

  const enrollment = await Enrollment.exists({
    student: student._id,
    course: { $in: courseIds },
    status: "active",
  });

  if (!enrollment) return null;

  return {
    conversationId: String(conversation._id),
    userId: String(otherUser._id),
  };
};

// ============================================================
// EMIT TO ACTIVE USER
// ============================================================

const emitToActiveUser = async (userId, event, payload) => {
  if (!io) return;

  const user = await User.findById(userId).select("status role").lean();

  if (!user || user.status !== "active" || !allowedRoles.includes(user.role)) {
    io.in(userRoom(userId)).disconnectSockets(true);
    return;
  }

  io.to(userRoom(userId)).emit(event, payload);
};

// ============================================================
// EMIT CONVERSATION EVENT
// ============================================================

export const emitConversationEvent = async (conversationId, event, payload) => {
  if (!io) return;

  try {
    const conversation = await Conversation.findById(conversationId).select("participants").lean();

    if (!conversation) return;

    await Promise.all(
      conversation.participants.map((userId) => emitToActiveUser(userId, event, payload))
    );
  } catch (error) {
    console.error("Không thể phát sự kiện chat:", error.message);
  }
};

// ============================================================
// BROADCAST ONLINE / OFFLINE
// ============================================================

const broadcastPresence = async (userId) => {
  if (!io) return;

  try {
    const conversations = await Conversation.find({
      participants: userId,
      status: "active",
    }).select("_id participants").lean();

    for (const conversation of conversations) {
      const partner = await getAllowedPartner(String(conversation._id), String(userId));

      if (!partner) continue;

      io.to(userRoom(partner.userId)).emit("chat:presence", {
        conversationId: partner.conversationId,
        userId: String(userId),
        online: isOnline(userId),
      });
    }
  } catch (error) {
    console.error("Không thể cập nhật trạng thái online:", error.message);
  }
};

// ============================================================
// INITIALIZE SOCKET SERVER
// ============================================================

export const initChatSocket = (httpServer) => {
  const allowedOrigins = (process.env.CLIENT_ORIGINS || "http://localhost:5173,http://127.0.0.1:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  const isAllowedOrigin = (origin) => !origin || allowedOrigins.includes(origin);

  io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => callback(null, isAllowedOrigin(origin)),
      methods: ["GET", "POST"],
    },
    allowRequest: (req, callback) => callback(null, isAllowedOrigin(req.headers.origin)),
    pingInterval: 25000,
    pingTimeout: 20000,
    maxHttpBufferSize: 100000,
  });

  io.use(authenticateSocket);

  // ==========================================================
  // SOCKET CONNECTION
  // ==========================================================

  io.on("connection", (socket) => {
    const { userId, expiresAt } = socket.data;

    const wasOnline = isOnline(userId);

    let typingConversationId = null;
    let typingTargetId = null;
    let pendingTypingConversationId = null;
    let typingTimer = null;
    let typingVersion = 0;
    let lastTypingEvent = 0;
    let lastPresenceRequest = 0;

    socket.join(userRoom(userId));

    // Chỉ thông báo online khi kết nối đầu tiên được tạo.
    if (!wasOnline) {
      void broadcastPresence(userId);
    }

    // ========================================================
    // ACCESS TOKEN EXPIRATION
    // ========================================================

    const expireTimer = setTimeout(() => {
      socket.emit("chat:reauth");
      socket.disconnect(true);
    }, Math.max(0, expiresAt - Date.now()));

    // ========================================================
    // GET PRESENCE LIST
    // ========================================================

    socket.on("chat:presence:get", async (payload) => {
      if (Date.now() - lastPresenceRequest < PRESENCE_INTERVAL) return;

      lastPresenceRequest = Date.now();

      const conversationIds = Array.isArray(payload?.conversationIds)
        ? [...new Set(payload.conversationIds)]
            .filter((id) => typeof id === "string" && mongoose.isValidObjectId(id))
            .slice(0, 50)
        : [];

      if (!conversationIds.length) return;

      try {
        const result = await Promise.all(
          conversationIds.map(async (conversationId) => {
            const partner = await getAllowedPartner(conversationId, userId);

            if (!partner) {
              return { conversationId, online: false };
            }

            return {
              conversationId,
              userId: partner.userId,
              online: isOnline(partner.userId),
            };
          })
        );

        if (socket.connected) {
          socket.emit("chat:presence:list", result);
        }
      } catch (error) {
        console.error("Không thể tải trạng thái online:", error.message);
      }
    });

    // ========================================================
    // STOP TYPING
    // ========================================================

    const stopTyping = () => {
      typingVersion += 1;

      clearTimeout(typingTimer);
      typingTimer = null;

      const conversationId = typingConversationId;
      const targetId = typingTargetId;

      typingConversationId = null;
      typingTargetId = null;
      pendingTypingConversationId = null;
      lastTypingEvent = 0;

      if (!conversationId || !targetId) return;

      io.to(userRoom(targetId)).emit("chat:typing", {
        conversationId,
        userId,
        sourceId: socket.id,
        typing: false,
      });
    };

    // ========================================================
    // HANDLE TYPING
    // ========================================================

    socket.on("chat:typing", async (payload) => {
      const conversationId = payload?.conversationId;
      const typing = payload?.typing;

      if (
        typeof conversationId !== "string" ||
        !mongoose.isValidObjectId(conversationId) ||
        typeof typing !== "boolean"
      ) return;

      // Người dùng ngừng nhập.
      if (!typing) {
        if (typingConversationId === conversationId || pendingTypingConversationId === conversationId) {
          stopTyping();
        }

        return;
      }

      // Dừng trạng thái cũ nếu chuyển cuộc trò chuyện.
      if (
        (typingConversationId && typingConversationId !== conversationId) ||
        (pendingTypingConversationId && pendingTypingConversationId !== conversationId)
      ) {
        stopTyping();
      }

      // Hạn chế gửi quá nhiều sự kiện khi nhập liên tục.
      if (Date.now() - lastTypingEvent < TYPING_INTERVAL) return;

      lastTypingEvent = Date.now();

      pendingTypingConversationId = conversationId;

      const version = ++typingVersion;

      try {
        const partner = await getAllowedPartner(conversationId, userId);

        // Bỏ qua kết quả cũ nếu đã ngừng nhập hoặc ngắt kết nối.
        if (!socket.connected || version !== typingVersion) return;

        pendingTypingConversationId = null;

        if (!partner) {
          stopTyping();
          return;
        }

        typingConversationId = conversationId;
        typingTargetId = partner.userId;

        clearTimeout(typingTimer);

        io.to(userRoom(partner.userId)).emit("chat:typing", {
          conversationId,
          userId,
          sourceId: socket.id,
          typing: true,
        });

        // Tự động tắt sau 3 giây nếu không có sự kiện nhập mới.
        typingTimer = setTimeout(stopTyping, TYPING_TIMEOUT);
      } catch (error) {
        if (version === typingVersion) stopTyping();

        console.error("Không thể cập nhật trạng thái đang nhập:", error.message);
      }
    });

    // ========================================================
    // DISCONNECT
    // ========================================================

    socket.on("disconnect", () => {
      clearTimeout(expireTimer);

      stopTyping();

      // Chỉ offline khi tất cả kết nối của tài khoản đã ngắt.
      if (!isOnline(userId)) {
        void broadcastPresence(userId);
      }
    });
  });

  return io;
};