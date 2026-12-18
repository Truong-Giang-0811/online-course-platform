import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/role.middleware.js";
import { uploadChatAttachments } from "../middlewares/upload.middleware.js";
import { getContacts, createConversation, getConversations, getConversationById, getMessages, sendMessage, markAsRead, getUnreadCount, getAttachment, recallMessage } from "../controllers/chat.controller.js";
import * as chatService from "../services/chat.service.js";

const router = Router();

// Chỉ GV và HV đã đăng nhập mới được sử dụng.
router.use(authenticate, authorize("instructor", "student"));

// Kiểm tra quyền trước khi tiếp nhận file upload.
const authorizeChatUpload = async (req, res, next) => {
  try {
    const conversation = await chatService.getConversationById(req.params.id, req.user);

    if (!conversation.canSendMessage) {
      return res.status(403).json({
        success: false,
        message: "Cuộc trò chuyện hiện không cho phép gửi tin nhắn.",
      });
    }

    return next();
  } catch (error) {
    const statusCode = error.statusCode || 500;

    return res.status(statusCode).json({
      success: false,
      message: statusCode >= 500 ? "Không thể kiểm tra quyền gửi tin nhắn." : error.message,
    });
  }
};

// Danh sách liên hệ và số tin nhắn chưa đọc.
router.get("/contacts", getContacts);
router.get("/unread-count", getUnreadCount);

// Cuộc trò chuyện.
router.get("/conversations", getConversations);
router.post("/conversations", createConversation);
router.get("/conversations/:id", getConversationById);

// Tin nhắn.
router.get("/conversations/:id/messages", getMessages);
router.post("/conversations/:id/messages", authorizeChatUpload, uploadChatAttachments, sendMessage);
router.patch("/conversations/:id/read", markAsRead);

// Xem và tải file đính kèm.
router.get("/conversations/:id/messages/:messageId/attachments/:attachmentId", getAttachment);

// Thu hồi tin nhắn.
router.patch("/conversations/:id/messages/:messageId/recall", recallMessage);

export default router;