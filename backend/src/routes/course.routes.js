
import { Router } from "express";
import sectionRoutes from "./section.routes.js";

import {
  createCourse,
  getCourses,
  getCourseById,
  updateCourse,
  deleteCourse,
  getMyCourses,
  publishCourse,
  unpublishCourse,
} from "../controllers/course.controller.js";

import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/role.middleware.js";

import {
  requireInstructorProfile,
  requireCourseOwner,
} from "../middlewares/course-access.middleware.js";

const router = Router();

// Các API chương và bài học tự kiểm tra quyền.
router.use("/:courseId/sections", sectionRoutes);

// Chỉ giảng viên được tạo khóa học.
router.post(
  "/",
  authenticate,
  authorize("instructor"),
  requireInstructorProfile,
  createCourse
);

// Khóa học của giảng viên.
router.get(
  "/mine",
  authenticate,
  authorize("instructor"),
  getMyCourses
);

// Admin được xem toàn bộ.
// Instructor và Student theo quyền hiện có.
router.get(
  "/",
  authenticate,
  authorize("student", "instructor", "admin"),
  getCourses
);

// Admin hoặc giảng viên sở hữu được quản lý xuất bản.
router.patch(
  "/:id/publish",
  authenticate,
  authorize("instructor", "admin"),
  requireCourseOwner,
  publishCourse
);

router.patch(
  "/:id/unpublish",
  authenticate,
  authorize("instructor", "admin"),
  requireCourseOwner,
  unpublishCourse
);

// Admin vẫn được xem chi tiết mọi khóa học.
router.get(
  "/:id",
  authenticate,
  authorize("student", "instructor", "admin"),
  getCourseById
);

// Chỉ giảng viên sở hữu được chỉnh sửa.
router.put(
  "/:id",
  authenticate,
  authorize("instructor"),
  requireCourseOwner,
  updateCourse
);

// Giữ quyền xử lý/xóa khóa học cho Admin.
router.delete(
  "/:id",
  authenticate,
  authorize("instructor", "admin"),
  requireCourseOwner,
  deleteCourse
);

export default router;
