import mongoose from "mongoose";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileTypeFromBuffer } from "file-type";
import { User, Course, Enrollment, Conversation, Message } from "../models/index.js";
import { uploadChatFile, deleteChatFile, getChatFileUrl } from "../libs/cloudinary.js";

const USER_FIELDS = "_id fullName avatarUrl role status";

const MAX_CHAT_FILES = 5;
const MAX_CHAT_FILE_SIZE = 10 * 1024 * 1024;
const MAX_CHAT_TOTAL_SIZE = 20 * 1024 * 1024;

const CHAT_IMAGE_EXTENSIONS = new Set([
  ".jpg", ".jpeg", ".png", ".webp",
]);

const CHAT_DOCUMENT_EXTENSIONS = new Set([
  ".pdf", ".doc", ".docx", ".ppt", ".pptx", ".xls", ".xlsx",
]);

const CHAT_MIME_TYPES = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

const fail = (message, statusCode = 400) => {
  throw Object.assign(new Error(message), { statusCode });
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const toId = (value) => {
  if (!mongoose.isObjectIdOrHexString(value)) fail("ID không hợp lệ.");
  return new mongoose.Types.ObjectId(value);
};

const getPagination = (query = {}, defaultLimit = 20) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
};

const paginationResult = (page, limit, total) => ({
  page, limit, total, totalPages: Math.ceil(total / limit),
});

// ============================================================
// KIỂM TRA QUYỀN NHẮN TIN
// ============================================================

const checkRelationship = async (currentUser, targetUserId) => {
  const target = await User.findById(toId(targetUserId)).select(USER_FIELDS).lean();

  if (!target || target.status !== "active") {
    fail("Người dùng không tồn tại hoặc đã bị khóa.", 404);
  }

  const validRoles =
    (currentUser.role === "student" && target.role === "instructor") ||
    (currentUser.role === "instructor" && target.role === "student");

  if (!validRoles) {
    fail("Chỉ hỗ trợ nhắn tin giữa giảng viên và học viên.", 403);
  }

  const studentId = currentUser.role === "student" ? currentUser.id : target._id;
  const instructorId = currentUser.role === "instructor" ? currentUser.id : target._id;

  const courseIds = await Course.find({ instructor: instructorId }).distinct("_id");

  const enrollment = await Enrollment.exists({
    student: studentId,
    course: { $in: courseIds },
    status: "active",
  });

  if (!enrollment) {
    fail("Hai tài khoản không có đăng ký khóa học hợp lệ.", 403);
  }

  return target;
};

const getAccessibleConversation = async (conversationId, userId) => {
  const conversation = await Conversation.findOne({
    _id: toId(conversationId),
    participants: toId(userId),
  }).lean();

  if (!conversation) {
    fail("Không tìm thấy cuộc trò chuyện.", 404);
  }

  return conversation;
};

// ============================================================
// DANH SÁCH NGƯỜI CÓ THỂ NHẮN TIN
// ============================================================

export const getContacts = async (user, query = {}) => {
  const { page, limit, skip } = getPagination(query);

  if (query.keyword !== undefined && typeof query.keyword !== "string") {
    fail("Từ khóa không hợp lệ.");
  }

  const keyword = (query.keyword || "").trim();

  if (keyword.length > 120) fail("Từ khóa quá dài.");

  const isStudent = user.role === "student";
  const userId = toId(user.id);

  const pipeline = [
    {
      $match: {
        status: "active",
        ...(isStudent ? { student: userId } : {}),
      },
    },
    {
      $lookup: {
        from: Course.collection.name,
        localField: "course",
        foreignField: "_id",
        as: "courseInfo",
      },
    },
    { $unwind: "$courseInfo" },

    ...(!isStudent ? [
      { $match: { "courseInfo.instructor": userId } },
    ] : []),

    {
      $group: {
        _id: isStudent ? "$courseInfo.instructor" : "$student",
        courses: {
          $addToSet: {
            _id: "$courseInfo._id",
            title: "$courseInfo.title",
          },
        },
      },
    },
    {
      $lookup: {
        from: User.collection.name,
        localField: "_id",
        foreignField: "_id",
        as: "contact",
      },
    },
    { $unwind: "$contact" },
    {
      $match: {
        "contact.status": "active",
        "contact.role": isStudent ? "instructor" : "student",
      },
    },
  ];

  if (keyword) {
    const regex = new RegExp(escapeRegex(keyword), "i");

    pipeline.push({
      $match: {
        $or: [
          { "contact.fullName": regex },
          { "courses.title": regex },
        ],
      },
    });
  }

  const [result] = await Enrollment.aggregate([
    ...pipeline,
    {
      $facet: {
        items: [
          { $sort: { "contact.fullName": 1, _id: 1 } },
          { $skip: skip },
          { $limit: limit },
          {
            $project: {
              _id: "$contact._id",
              fullName: "$contact.fullName",
              avatarUrl: "$contact.avatarUrl",
              role: "$contact.role",
              courses: 1,
            },
          },
        ],
        total: [{ $count: "value" }],
      },
    },
  ]);

  return {
    items: result?.items || [],
    pagination: paginationResult(page, limit, result?.total?.[0]?.value || 0),
  };
};

// ============================================================
// TẠO CUỘC TRÒ CHUYỆN
// ============================================================

export const createConversation = async (user, targetUserId) => {
  const targetId = toId(targetUserId);

  if (String(targetId) === String(user.id)) {
    fail("Không thể nhắn tin với chính mình.");
  }

  const target = await checkRelationship(user, targetId);

  const participants = [String(user.id), String(target._id)].sort();
  const participantKey = participants.join(":");

  await Conversation.init();

  // Tận dụng cuộc trò chuyện cũ nếu đã tồn tại.
  let conversation = await Conversation.findOne({
    participants: { $all: participants, $size: 2 },
  }).lean();

  if (!conversation) {
    try {
      conversation = await Conversation.findOneAndUpdate(
        { participantKey },
        {
          $setOnInsert: {
            participants,
            participantKey,
            status: "active",
          },
        },
        {
          upsert: true,
          new: true,
          runValidators: true,
          setDefaultsOnInsert: true,
        }
      ).lean();
    } catch (error) {
      // Hai người tạo cuộc trò chuyện cùng thời điểm.
      if (error.code !== 11000) throw error;

      conversation = await Conversation.findOne({ participantKey }).lean();

      if (!conversation) throw error;
    }
  }

  return getConversationById(conversation._id, user);
};

// ============================================================
// DANH SÁCH CUỘC TRÒ CHUYỆN
// ============================================================

export const getConversations = async (user, query = {}) => {
  const { page, limit, skip } = getPagination(query);
  const userId = toId(user.id);

  if (query.keyword !== undefined && typeof query.keyword !== "string") {
    fail("Từ khóa không hợp lệ.");
  }

  const keyword = (query.keyword || "").trim();

  if (keyword.length > 120) fail("Từ khóa quá dài.");

  const pipeline = [
    {
      $match: {
        participants: userId,
      },
    },
    {
      $set: {
        otherUserId: {
          $arrayElemAt: [
            { $filter: { input: "$participants", as: "participant", cond: { $ne: ["$$participant", userId] } } },
            0,
          ],
        },
        activityAt: { $ifNull: ["$lastMessageAt", "$createdAt"] },
      },
    },
    {
      $lookup: {
        from: User.collection.name,
        localField: "otherUserId",
        foreignField: "_id",
        as: "otherUser",
      },
    },
    {
      $unwind: {
        path: "$otherUser",
        preserveNullAndEmptyArrays: true,
      },
    },
  ];

  if (keyword) {
    const regex = new RegExp(escapeRegex(keyword), "i");

    pipeline.push({
      $match: {
        "otherUser.fullName": regex,
      },
    });
  }

  const [result] = await Conversation.aggregate([
    ...pipeline,
    {
      $facet: {
        items: [
          { $sort: { activityAt: -1, _id: -1 } },
          { $skip: skip },
          { $limit: limit },
          {
            $lookup: {
              from: Message.collection.name,
              let: { conversationId: "$_id" },
              pipeline: [
                {
                  $match: {
                    $expr: { $eq: ["$conversation", "$$conversationId"] },
                    sender: { $ne: userId },
                    "readBy.user": { $ne: userId },
                    deletedAt: null,
                  },
                },
                { $count: "value" },
              ],
              as: "unread",
            },
          },
          {
            $project: {
              participants: 1,
              otherUser: {
                _id: "$otherUser._id",
                fullName: "$otherUser.fullName",
                avatarUrl: "$otherUser.avatarUrl",
                role: "$otherUser.role",
                status: "$otherUser.status",
              },
              status: 1,
              lastMessageAt: 1,
              lastMessagePreview: 1,
              createdAt: 1,
              updatedAt: 1,
              unreadCount: { $ifNull: [{ $arrayElemAt: ["$unread.value", 0] }, 0] },
            },
          },
        ],
        total: [{ $count: "value" }],
      },
    },
  ]);

  return {
    items: result?.items || [],
    pagination: paginationResult(page, limit, result?.total?.[0]?.value || 0),
  };
};

// ============================================================
// CHI TIẾT CUỘC TRÒ CHUYỆN
// ============================================================

export const getConversationById = async (conversationId, user) => {
  const conversation = await getAccessibleConversation(conversationId, user.id);

  const targetId = conversation.participants.find((id) => String(id) !== String(user.id));

  const otherUser = await User.findById(targetId).select(USER_FIELDS).lean();

  const unreadCount = await Message.countDocuments({
    conversation: conversation._id,
    sender: { $ne: user.id },
    "readBy.user": { $ne: user.id },
    deletedAt: null,
  });

  let canSendMessage = false;

  if (conversation.status === "active" && otherUser?.status === "active") {
    try {
      await checkRelationship(user, targetId);
      canSendMessage = true;
    } catch (error) {
      if (![403, 404].includes(error.statusCode)) throw error;
    }
  }

  return {
    _id: conversation._id,
    participants: conversation.participants,
    otherUser,
    status: conversation.status,
    lastMessageAt: conversation.lastMessageAt,
    lastMessagePreview: conversation.lastMessagePreview,
    createdAt: conversation.createdAt,
    updatedAt: conversation.updatedAt,
    unreadCount,
    canSendMessage,
  };
};

// ============================================================
// LỊCH SỬ TIN NHẮN
// ============================================================

export const getMessages = async (conversationId, userId, query = {}) => {
  const conversation = await getAccessibleConversation(conversationId, userId);
  const { page, limit, skip } = getPagination(query, 30);

  const filter = { conversation: conversation._id };

  if (query.before) {
    const anchor = await Message.findOne({
      _id: toId(query.before),
      conversation: conversation._id,
    }).select("_id createdAt").lean();

    if (!anchor) fail("Mốc tin nhắn không hợp lệ.", 404);

    filter.$or = [
      { createdAt: { $lt: anchor.createdAt } },
      { createdAt: anchor.createdAt, _id: { $lt: anchor._id } },
    ];
  }

  const [messages, total] = await Promise.all([
    Message.find(filter)
      .populate("sender", "_id fullName avatarUrl role")
      .sort({ createdAt: -1, _id: -1 })
      .skip(query.before ? 0 : skip)
      .limit(limit + 1)
      .lean(),

    Message.countDocuments({ conversation: conversation._id }),
  ]);

  const hasMore = messages.length > limit;

  const items = messages.slice(0, limit).reverse().map((message) => {
    if (!message.deletedAt) return message;

    return {
      ...message,
      content: "",
      attachments: [],
    };
  });

  return {
    items,
    pagination: {
      ...paginationResult(page, limit, total),
      hasMore,
      nextBefore: hasMore ? String(items[0]?._id || "") : null,
    },
  };
};

// ============================================================
// GỬI TIN NHẮN VĂN BẢN VÀ FILE
// ============================================================

export const sendMessage = async (conversationId, user, payload = {}, files = []) => {
  const conversation = await getAccessibleConversation(conversationId, user.id);

  if (conversation.status !== "active") {
    fail("Cuộc trò chuyện hiện không cho phép gửi tin nhắn.", 403);
  }

  const targetId = conversation.participants.find((id) => String(id) !== String(user.id));

  await checkRelationship(user, targetId);

  if (payload.content !== undefined && typeof payload.content !== "string") {
    fail("Nội dung tin nhắn không hợp lệ.");
  }

  const content = (payload.content || "").trim();

  if (content.length > 5000) {
    fail("Tin nhắn không được vượt quá 5000 ký tự.");
  }

  const validatedFiles = await validateChatFiles(files);

  if (!content && !validatedFiles.length) {
    fail("Tin nhắn không được để trống.");
  }

  let attachments = [];
  let message = null;

  try {
    // Upload file lên Cloudinary.
    attachments = await uploadMessageAttachments(conversation._id, validatedFiles);

    // Kiểm tra lại quyền sau khi upload.
    const latestConversation = await getAccessibleConversation(conversationId, user.id);

    if (latestConversation.status !== "active") {
      fail("Cuộc trò chuyện hiện không cho phép gửi tin nhắn.", 403);
    }

    await checkRelationship(user, targetId);

    const messageType = getMessageType(content, attachments);

    // Lưu tin nhắn vào MongoDB.
    message = await Message.create({
      conversation: conversation._id,
      sender: user.id,
      content,
      messageType,
      attachments,
      readBy: [{ user: user.id, readAt: new Date() }],
    });
  } catch (error) {
    // Chỉ xóa file khi tin nhắn chưa được lưu thành công.
    if (!message) {
      await cleanupAttachments(attachments);
    }

    throw error;
  }

  const preview = getMessagePreview(content, attachments);

  // Cập nhật nội dung cuối cùng của cuộc trò chuyện.
  try {
    await Conversation.updateOne(
      {
        _id: conversation._id,
        $or: [
          { lastMessageAt: null },
          { lastMessageAt: { $lte: message.createdAt } },
        ],
      },
      {
        $set: {
          lastMessageAt: message.createdAt,
          lastMessagePreview: preview,
        },
      }
    );
  } catch (error) {
    console.error("Không thể cập nhật preview cuộc trò chuyện:", error);
  }

  return Message.findById(message._id)
    .populate("sender", "_id fullName avatarUrl role")
    .lean();
};

// ============================================================
// XỬ LÝ FILE ĐÍNH KÈM
// ============================================================

const normalizeFileName = (value) => {
  const originalName = String(value || "");

  const decoded = Buffer.from(originalName, "latin1").toString("utf8");
  const name = decoded.includes("\uFFFD") ? originalName : decoded;

  return path.basename(name.replace(/\\/g, "/"))
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .trim()
    .slice(0, 255);
};

const validateChatFile = async (file) => {
  if (!file || !Buffer.isBuffer(file.buffer) || !file.buffer.length) {
    fail("File đính kèm không hợp lệ.");
  }

  const name = normalizeFileName(file.originalname);
  const extension = path.extname(name).toLowerCase();

  const isImage = CHAT_IMAGE_EXTENSIONS.has(extension);
  const isDocument = CHAT_DOCUMENT_EXTENSIONS.has(extension);

  if (!isImage && !isDocument) {
    fail(`Định dạng file "${name}" không được hỗ trợ.`);
  }

  if (file.buffer.length > MAX_CHAT_FILE_SIZE) {
    fail(`File "${name}" vượt quá dung lượng 10 MB.`, 413);
  }

  let detected;

  try {
    detected = await fileTypeFromBuffer(file.buffer);
  } catch {
    fail(`Không thể xác định định dạng file "${name}".`);
  }

  if (!detected) {
    fail(`Không thể xác định nội dung file "${name}".`);
  }

  const expectedExtension = extension === ".jpeg" ? "jpg" : extension.slice(1);

  // DOC, XLS, PPT cũ có thể được nhận diện chung là CFB.
  const legacyOffice = [".doc", ".xls", ".ppt"].includes(extension);

  const validContent = detected.ext === expectedExtension ||
    (legacyOffice && detected.ext === "cfb");

  if (!validContent) {
    fail(`Nội dung file "${name}" không khớp với định dạng.`);
  }

  return {
    name,
    extension,
    mimeType: CHAT_MIME_TYPES[extension],
    sizeBytes: file.buffer.length,
    type: isImage ? "image" : "file",
    buffer: file.buffer,
  };
};

const validateChatFiles = async (files = []) => {
  if (!Array.isArray(files)) {
    fail("Danh sách file không hợp lệ.");
  }

  if (files.length > MAX_CHAT_FILES) {
    fail("Chỉ được gửi tối đa 5 file mỗi tin nhắn.");
  }

  const totalSize = files.reduce((sum, file) => sum + (file.buffer?.length || 0), 0);

  if (totalSize > MAX_CHAT_TOTAL_SIZE) {
    fail("Tổng dung lượng file không được vượt quá 20 MB.", 413);
  }

  const validatedFiles = [];

  for (const file of files) {
    validatedFiles.push(await validateChatFile(file));
  }

  return validatedFiles;
};

const cleanupAttachments = async (attachments = []) => {
  await Promise.allSettled(
    attachments.map((attachment) => deleteChatFile(attachment.publicId))
  );
};

const uploadMessageAttachments = async (conversationId, files) => {
  const attachments = [];

  try {
    for (const file of files) {
      const publicId = `cgndemy/chat/${conversationId}/${randomUUID()}${file.extension}`;

      // Lưu ID trước khi upload để có thể dọn file nếu upload thất bại.
      const attachment = {
        publicId,
        url: "",
        name: file.name,
        mimeType: file.mimeType,
        sizeBytes: file.sizeBytes,
        resourceType: "raw",
        type: file.type,
      };

      attachments.push(attachment);

      const result = await uploadChatFile(file.buffer, publicId);

      if (!result?.public_id) {
        fail("Không thể lưu file đính kèm.", 502);
      }

      attachment.publicId = result.public_id;
    }

    return attachments;
  } catch (error) {
    await cleanupAttachments(attachments);
    throw error;
  }
};

const getMessageType = (content, attachments) => {
  if (!attachments.length) return "text";

  if (content) return "mixed";

  if (attachments.every((item) => item.type === "image")) {
    return "image";
  }

  if (attachments.every((item) => item.type === "file")) {
    return "file";
  }

  return "mixed";
};

const getMessagePreview = (content, attachments) => {
  if (content) return content.slice(0, 300);

  if (attachments.every((item) => item.type === "image")) {
    return `[Hình ảnh] ${attachments.length} ảnh`;
  }

  if (attachments.length === 1) {
    return `[Tệp đính kèm] ${attachments[0].name}`.slice(0, 300);
  }

  return `[Tệp đính kèm] ${attachments.length} file`;
}; 

// ============================================================
// ĐÁNH DẤU ĐÃ ĐỌC
// ============================================================

export const markAsRead = async (conversationId, userId, throughMessageId) => {
  const conversation = await getAccessibleConversation(conversationId, userId);

  const message = await Message.findOne({
    _id: toId(throughMessageId),
    conversation: conversation._id,
  }).select("_id createdAt").lean();

  if (!message) {
    fail("Không tìm thấy tin nhắn.", 404);
  }

  const readAt = new Date();

  const result = await Message.updateMany(
    {
      conversation: conversation._id,
      sender: { $ne: userId },
      "readBy.user": { $ne: userId },
      deletedAt: null,
      $or: [
        { createdAt: { $lt: message.createdAt } },
        { createdAt: message.createdAt, _id: { $lte: message._id } },
      ],
    },
    {
      $push: {
        readBy: { user: userId, readAt },
      },
    }
  );

  const unreadCount = await Message.countDocuments({
    conversation: conversation._id,
    sender: { $ne: userId },
    "readBy.user": { $ne: userId },
    deletedAt: null,
  });

  return {
    conversationId: conversation._id,
    userId,
    throughMessageId: message._id,
    modifiedCount: result.modifiedCount,
    unreadCount,
    readAt,
  };
};

// ============================================================
// TỔNG SỐ TIN NHẮN CHƯA ĐỌC
// ============================================================

export const getUnreadCount = async (userId) => {
  const conversationIds = await Conversation.find({
    participants: userId,
  }).distinct("_id");

  const unreadCount = await Message.countDocuments({
    conversation: { $in: conversationIds },
    sender: { $ne: userId },
    "readBy.user": { $ne: userId },
    deletedAt: null,
  });

  return { unreadCount };
};

// ============================================================
// TRUY XUẤT FILE ĐÍNH KÈM
// ============================================================

export const getMessageAttachment = async (
  conversationId,
  messageId,
  attachmentId,
  userId
) => {
  const conversation = await getAccessibleConversation(conversationId, userId);

  const message = await Message.findOne({
    _id: toId(messageId),
    conversation: conversation._id,
    deletedAt: null,
  }).select("attachments").lean();

  if (!message) {
    fail("Không tìm thấy tin nhắn.", 404);
  }

  const id = toId(attachmentId);

  const attachment = message.attachments.find(
    (item) => String(item._id) === String(id)
  );

  if (!attachment || !attachment.publicId) {
    fail("Không tìm thấy file đính kèm.", 404);
  }

  const url = getChatFileUrl(attachment.publicId);

  const response = await fetch(url, {
    signal: AbortSignal.timeout(30000),
    redirect: "error",
  });

  if (!response.ok) {
    fail("Không thể truy xuất file đính kèm.", 502);
  }

  const buffer = Buffer.from(await response.arrayBuffer());

  if (buffer.length > MAX_CHAT_FILE_SIZE) {
    fail("File vượt quá dung lượng cho phép.", 413);
  }

  return {
    buffer,
    name: attachment.name,
    mimeType: attachment.mimeType,
    type: attachment.type,
    sizeBytes: buffer.length,
  };
};

// ============================================================
// THU HỒI TIN NHẮN
// ============================================================

export const recallMessage = async (conversationId, messageId, user) => {
  const conversation = await getAccessibleConversation(conversationId, user.id);

  const originalMessage = await Message.findOne({
    _id: toId(messageId),
    conversation: conversation._id,
  }).select("+pendingFileDeletes").lean();

  if (!originalMessage) {
    fail("Không tìm thấy tin nhắn.", 404);
  }

  // Chỉ người gửi mới được thu hồi.
  if (String(originalMessage.sender) !== String(user.id)) {
    fail("Bạn chỉ được thu hồi tin nhắn của chính mình.", 403);
  }

  let recalledMessage = originalMessage;

  // Chỉ thực hiện thu hồi một lần.
  if (!originalMessage.deletedAt) {
    const publicIds = [...new Set(
      (originalMessage.attachments || [])
        .map((item) => item.publicId)
        .filter(Boolean)
    )];

    recalledMessage = await Message.findOneAndUpdate(
      {
        _id: originalMessage._id,
        conversation: conversation._id,
        sender: user.id,
        deletedAt: null,
      },
      {
        $set: {
          content: "",
          attachments: [],
          deletedAt: new Date(),
          pendingFileDeletes: publicIds,
        },
      },
      { new: true, runValidators: true }
    ).select("+pendingFileDeletes").lean();

    // Xử lý trường hợp thu hồi đồng thời từ nhiều tab.
    if (!recalledMessage) {
      recalledMessage = await Message.findById(originalMessage._id)
        .select("+pendingFileDeletes").lean();
    }
  }

  if (!recalledMessage) {
    fail("Không tìm thấy tin nhắn.", 404);
  }

  // ==========================================================
  // CẬP NHẬT PREVIEW CUỘC TRÒ CHUYỆN
  // ==========================================================

  try {
    const lastMessage = await Message.findOne({
      conversation: conversation._id,
    }).sort({ createdAt: -1, _id: -1 }).select("_id createdAt").lean();

    if (lastMessage && String(lastMessage._id) === String(recalledMessage._id)) {
      await Conversation.updateOne(
        {
          _id: conversation._id,
          lastMessageAt: recalledMessage.createdAt,
        },
        {
          $set: {
            lastMessagePreview: "Tin nhắn đã được thu hồi",
          },
        }
      );
    }
  } catch (error) {
    console.error("Recall message preview error:", error);
  }

  // ==========================================================
  // XÓA FILE TRÊN CLOUDINARY
  // ==========================================================

  const pendingFiles = recalledMessage.pendingFileDeletes || [];

  await Promise.allSettled(
    pendingFiles.map(async (publicId) => {
      try {
        const result = await deleteChatFile(publicId);

        if (!["ok", "not found"].includes(result?.result)) {
          throw new Error("Cloudinary chưa xác nhận xóa file.");
        }

        // Chỉ xóa ID khỏi danh sách chờ khi Cloudinary xác nhận.
        await Message.updateOne(
          { _id: recalledMessage._id },
          { $pull: { pendingFileDeletes: publicId } }
        );
      } catch (error) {
        console.error(`Không thể xóa file chat ${publicId}:`, error);
      }
    })
  );

  // Không trả thông tin file nội bộ về Frontend.
  const message = await Message.findById(recalledMessage._id)
    .populate("sender", "_id fullName avatarUrl role")
    .select("-pendingFileDeletes")
    .lean();

  return {
    ...message,
    content: "",
    attachments: [],
  };
};