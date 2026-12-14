import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/role.middleware.js";
import { getContacts, createConversation, getConversations, getConversationById, getMessages, sendMessage, markAsRead, getUnreadCount } from "../controllers/chat.controller.js";

const router = Router();

// Chỉ GV và HV đã đăng nhập mới được sử dụng.
router.use(authenticate, authorize("instructor", "student"));

// Danh sách liên hệ và số tin nhắn chưa đọc.
router.get("/contacts", getContacts);
router.get("/unread-count", getUnreadCount);

// Cuộc trò chuyện.
router.get("/conversations", getConversations);
router.post("/conversations", createConversation);
router.get("/conversations/:id", getConversationById);

// Tin nhắn.
router.get("/conversations/:id/messages", getMessages);
router.post("/conversations/:id/messages", sendMessage);
router.patch("/conversations/:id/read", markAsRead);

export default router;