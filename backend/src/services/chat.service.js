import mongoose from "mongoose";
import { User, Course, Enrollment, Conversation, Message } from "../models/index.js";

const USER_FIELDS = "_id fullName avatarUrl role status";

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
// GỬI TIN NHẮN VĂN BẢN
// ============================================================

export const sendMessage = async (conversationId, user, payload = {}) => {
  const conversation = await getAccessibleConversation(conversationId, user.id);

  if (conversation.status !== "active") {
    fail("Cuộc trò chuyện hiện không cho phép gửi tin nhắn.", 403);
  }

  const targetId = conversation.participants.find((id) => String(id) !== String(user.id));

  // Kiểm tra lại quyền học mỗi khi gửi tin nhắn.
  await checkRelationship(user, targetId);

  if (typeof payload.content !== "string") {
    fail("Nội dung tin nhắn không hợp lệ.");
  }

  const content = payload.content.trim();

  if (!content) fail("Tin nhắn không được để trống.");
  if (content.length > 5000) fail("Tin nhắn không được vượt quá 5000 ký tự.");

  const message = await Message.create({
    conversation: conversation._id,
    sender: user.id,
    content,
    messageType: "text",
    attachments: [],
    readBy: [{ user: user.id, readAt: new Date() }],
  });

  // Không để một yêu cầu gửi cũ ghi đè preview của tin nhắn mới hơn.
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
        lastMessagePreview: content.slice(0, 300),
      },
    }
  );

  return Message.findById(message._id)
    .populate("sender", "_id fullName avatarUrl role")
    .lean();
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