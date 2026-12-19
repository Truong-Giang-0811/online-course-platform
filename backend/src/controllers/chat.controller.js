import * as chatService from "../services/chat.service.js";
import { emitConversationEvent } from "../sockets/chat.socket.js";

const handleError = (res, error) => {
  const statusCode = error.statusCode || 500;

  if (statusCode >= 500) console.error("Chat Controller Error:", error);

  return res.status(statusCode).json({
    success: false,
    message: statusCode >= 500 ? "Đã xảy ra lỗi khi xử lý tin nhắn." : error.message,
  });
};

// Danh sách người có thể nhắn tin.
export const getContacts = async (req, res) => {
  try {
    const result = await chatService.getContacts(req.user, req.query);

    return res.status(200).json({
      success: true,
      message: "Lấy danh sách liên hệ thành công.",
      data: result.items,
      pagination: result.pagination,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// Tạo hoặc lấy cuộc trò chuyện đã tồn tại.
export const createConversation = async (req, res) => {
  try {
    const data = await chatService.createConversation(req.user, req.body?.targetUserId);

    await emitConversationEvent(data._id, "chat:conversation", {
      conversationId: String(data._id),
    });

    return res.status(200).json({
      success: true,
      message: "Mở cuộc trò chuyện thành công.",
      data,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// Danh sách cuộc trò chuyện.
export const getConversations = async (req, res) => {
  try {
    const result = await chatService.getConversations(req.user, req.query);

    return res.status(200).json({
      success: true,
      message: "Lấy danh sách cuộc trò chuyện thành công.",
      data: result.items,
      pagination: result.pagination,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// Chi tiết cuộc trò chuyện.
export const getConversationById = async (req, res) => {
  try {
    const data = await chatService.getConversationById(req.params.id, req.user);

    return res.status(200).json({
      success: true,
      message: "Lấy chi tiết cuộc trò chuyện thành công.",
      data,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// Lịch sử tin nhắn.
export const getMessages = async (req, res) => {
  try {
    const result = await chatService.getMessages(req.params.id, req.user.id, req.query);

    return res.status(200).json({
      success: true,
      message: "Lấy lịch sử tin nhắn thành công.",
      data: result.items,
      pagination: result.pagination,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// Gửi tin nhắn văn bản hoặc file.
export const sendMessage = async (req, res) => {
  try {
    const data = await chatService.sendMessage(
      req.params.id,
      req.user,
      req.body || {},
      req.files || []
    );

    await emitConversationEvent(req.params.id, "chat:message", {
      conversationId: req.params.id,
      message: data,
    });

    return res.status(201).json({
      success: true,
      message: "Gửi tin nhắn thành công.",
      data,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// Xem ảnh hoặc tải file đính kèm.
export const getAttachment = async (req, res) => {
  try {
    const attachment = await chatService.getMessageAttachment(
      req.params.id,
      req.params.messageId,
      req.params.attachmentId,
      req.user.id
    );

    const inline = attachment.type === "image" && req.query.download !== "1";

    const encodedName = encodeURIComponent(attachment.name)
      .replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);

    res.setHeader("Content-Type", attachment.mimeType);
    res.setHeader("Content-Length", attachment.sizeBytes);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");

    res.setHeader(
      "Content-Disposition",
      `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodedName}`
    );

    return res.status(200).send(attachment.buffer);
  } catch (error) {
    return handleError(res, error);
  }
};

// Đánh dấu đã đọc.
export const markAsRead = async (req, res) => {
  try {
    const data = await chatService.markAsRead(req.params.id, req.user.id, req.body?.throughMessageId);

    if (data.modifiedCount > 0) {
      await emitConversationEvent(req.params.id, "chat:read", data);
    }

    return res.status(200).json({
      success: true,
      message: "Đánh dấu đã đọc thành công.",
      data,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// Tổng số tin nhắn chưa đọc.
export const getUnreadCount = async (req, res) => {
  try {
    const data = await chatService.getUnreadCount(req.user.id);

    return res.status(200).json({
      success: true,
      message: "Lấy số tin nhắn chưa đọc thành công.",
      data,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// Thu hồi tin nhắn.
export const recallMessage = async (req, res) => {
  try {
    const data = await chatService.recallMessage(
      req.params.id,
      req.params.messageId,
      req.user
    );

    // Tận dụng sự kiện chat:message hiện tại để đồng bộ tin nhắn.
    await emitConversationEvent(req.params.id, "chat:message", {
      conversationId: req.params.id,
      message: data,
    });

    return res.status(200).json({
      success: true,
      message: "Thu hồi tin nhắn thành công.",
      data,
    });
  } catch (error) {
    return handleError(res, error);
  }
};