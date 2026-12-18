
import { Router } from "express";

import {
  getMyProfile,
  updateMyProfile,
  changeMyPassword,
} from "../controllers/profile.controller.js";

import { authenticate } from "../middlewares/auth.middleware.js";

const router = Router();

// Tất cả API Profile đều yêu cầu đăng nhập.
router.use(authenticate);

// Xem thông tin cá nhân.
router.get("/", getMyProfile);

// Cập nhật hồ sơ cá nhân.
router.patch("/", updateMyProfile);

// Đổi mật khẩu.
router.patch("/password", changeMyPassword);

export default router;
