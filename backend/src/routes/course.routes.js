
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

// Quản lý chương thuộc khóa học
router.use("/:courseId/sections", sectionRoutes);

// Tạo khóa học
// Instructor phải có hồ sơ, không cần Admin xét duyệt.
router.post(
  "/",
  authenticate,
  authorize("instructor", "admin"),
  requireInstructorProfile,
  createCourse
);

// Danh sách khóa học của giảng viên
// Đặt trước /:id
router.get(
  "/mine",
  authenticate,
  authorize("instructor"),
  getMyCourses
);

// Danh sách khóa học
router.get(
  "/",
  authenticate,
  authorize("student", "instructor", "admin"),
  getCourses
);

// Xuất bản khóa học
router.patch(
  "/:id/publish",
  authenticate,
  authorize("instructor", "admin"),
  requireCourseOwner,
  publishCourse
);

// Gỡ xuất bản khóa học
router.patch(
  "/:id/unpublish",
  authenticate,
  authorize("instructor", "admin"),
  requireCourseOwner,
  unpublishCourse
);

// Chi tiết khóa học
router.get(
  "/:id",
  authenticate,
  authorize("student", "instructor", "admin"),
  getCourseById
);

// Cập nhật khóa học
router.put(
  "/:id",
  authenticate,
  authorize("instructor", "admin"),
  requireCourseOwner,
  updateCourse
);

// Xóa khóa học
router.delete(
  "/:id",
  authenticate,
  authorize("instructor", "admin"),
  requireCourseOwner,
  deleteCourse
);

export default router;
