
import { Router } from "express";

import {
  register,
  registerInstructor,
  login,
  refresh,
  logout,
  logoutAll,
  getMe,
  verifyEmail,
  resendVerification,
  forgotPassword,
  verifyResetCode,
  resetPassword,
  googleLogin,
  verifyTwoFactorLogin,
  setupTwoFactor,
  enableTwoFactor,
  disableTwoFactor,
} from "../controllers/auth.controller.js";

import { authenticate } from "../middlewares/auth.middleware.js";
import { authLimiter } from "../middlewares/security.middleware.js";
import { verifyCaptcha } from "../middlewares/captcha.middleware.js";

const router = Router();

// Đăng ký học viên
router.post("/register", authLimiter, verifyCaptcha, register);

// Đăng ký giảng viên - không cần Admin xét duyệt
router.post("/register-instructor", authLimiter, verifyCaptcha, registerInstructor);

// Đăng nhập chung cho cả 3 actor
router.post("/login", authLimiter, verifyCaptcha, login);
router.post("/google", authLimiter, googleLogin);
router.post("/2fa/verify", authLimiter, verifyTwoFactorLogin);

// Xác thực email bằng mã OTP
router.post("/verify-email", authLimiter, verifyEmail);
router.post("/resend-verification", authLimiter, resendVerification);

// Quên mật khẩu: gửi mã -> kiểm tra mã -> đặt mật khẩu mới
router.post("/forgot-password", authLimiter, verifyCaptcha, forgotPassword);
router.post("/forgot-password/verify", authLimiter, verifyResetCode);
router.post("/reset-password", authLimiter, resetPassword);

// Bật/tắt xác thực 2 lớp (người dùng đã đăng nhập)
router.post("/2fa/setup", authenticate, setupTwoFactor);
router.post("/2fa/enable", authenticate, authLimiter, enableTwoFactor);
router.post("/2fa/disable", authenticate, authLimiter, disableTwoFactor);

// Quản lý phiên đăng nhập
router.post("/refresh", refresh);
router.post("/logout", logout);
router.post("/logout-all", authenticate, logoutAll);

// Thông tin người dùng hiện tại
router.get("/me", authenticate, getMe);

export default router;
