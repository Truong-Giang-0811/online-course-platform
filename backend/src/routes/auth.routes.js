
import { Router } from "express";

import {
  register,
  registerInstructor,
  login,
  refresh,
  logout,
  logoutAll,
  getMe,
} from "../controllers/auth.controller.js";

import { authenticate } from "../middlewares/auth.middleware.js";

const router = Router();

// Đăng ký học viên
router.post("/register", register);

// Đăng ký giảng viên - không cần Admin xét duyệt
router.post("/register-instructor", registerInstructor);

// Đăng nhập chung cho cả 3 actor
router.post("/login", login);

// Quản lý phiên đăng nhập
router.post("/refresh", refresh);
router.post("/logout", logout);
router.post("/logout-all", authenticate, logoutAll);

// Thông tin người dùng hiện tại
router.get("/me", authenticate, getMe);

export default router;
