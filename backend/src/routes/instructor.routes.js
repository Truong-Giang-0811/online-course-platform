
import { Router } from "express";

import {
  getInstructors,
  getInstructorById,
  updateInstructor,
  updateAccountStatus,
  getInstructorStats,
} from "../controllers/instructor.controller.js";

import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/role.middleware.js";

const router = Router();

// Chỉ Admin được sử dụng API quản lý giảng viên
router.use(
  authenticate,
  authorize("admin")
);

// Thống kê giảng viên
router.get("/stats", getInstructorStats);

// Danh sách giảng viên
router.get("/", getInstructors);

// Chi tiết giảng viên
router.get("/:id", getInstructorById);

// Cập nhật thông tin giảng viên
router.put("/:id", updateInstructor);

// Khóa / mở khóa tài khoản giảng viên
router.patch(
  "/:id/account-status",
  updateAccountStatus
);

export default router;
