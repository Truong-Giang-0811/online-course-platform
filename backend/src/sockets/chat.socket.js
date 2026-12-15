import { Server } from "socket.io";
import User from "../models/user.model.js";
import Conversation from "../models/conversation.model.js";
import { verifyAccessToken } from "../utils/jwt.js";

let io = null;

const userRoom = (userId) => `chat:user:${String(userId)}`;

const allowedRoles = ["instructor", "student"];

// Kiểm tra JWT và trạng thái tài khoản.
const authenticateSocket = async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;

    if (!token || typeof token !== "string") {
      return next(new Error("UNAUTHORIZED"));
    }

    const payload = verifyAccessToken(token);

    const user = await User.findById(payload.sub)
      .select("_id role status")
      .lean();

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

// Khởi tạo Socket.IO chung HTTP Server với Express.
export const initChatSocket = (httpServer) => {
  const allowedOrigins = (process.env.CLIENT_ORIGINS || "http://localhost:5173,http://127.0.0.1:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  const isAllowedOrigin = (origin) => !origin || allowedOrigins.includes(origin);

  io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        callback(null, isAllowedOrigin(origin));
      },
      methods: ["GET", "POST"],
    },
    allowRequest: (req, callback) => {
      callback(null, isAllowedOrigin(req.headers.origin));
    },
    pingInterval: 25000,
    pingTimeout: 20000,
    maxHttpBufferSize: 100000,
  });

  io.use(authenticateSocket);

  io.on("connection", (socket) => {
    const { userId, expiresAt } = socket.data;

    socket.join(userRoom(userId));

    // Yêu cầu xác thực lại khi access token hết hạn.
    const expireTimer = setTimeout(() => {
      socket.emit("chat:reauth");
      socket.disconnect(true);
    }, Math.max(0, expiresAt - Date.now()));

    socket.on("disconnect", () => {
      clearTimeout(expireTimer);
    });
  });

  return io;
};

// Kiểm tra tài khoản trước khi phát sự kiện.
const emitToActiveUser = async (userId, event, payload) => {
  if (!io) return;

  const user = await User.findById(userId)
    .select("status role")
    .lean();

  if (!user || user.status !== "active" || !allowedRoles.includes(user.role)) {
    io.in(userRoom(userId)).disconnectSockets(true);
    return;
  }

  io.to(userRoom(userId)).emit(event, payload);
};

// Chỉ phát sự kiện đến hai thành viên của cuộc trò chuyện.
export const emitConversationEvent = async (conversationId, event, payload) => {
  if (!io) return;

  try {
    const conversation = await Conversation.findById(conversationId)
      .select("participants")
      .lean();

    if (!conversation) return;

    await Promise.all(
      conversation.participants.map((userId) =>
        emitToActiveUser(userId, event, payload)
      )
    );
  } catch (error) {
    console.error("Không thể phát sự kiện chat:", error.message);
  }
};