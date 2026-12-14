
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

import {
  getMyOverview,
  getMyCourseStudents,
} from "../controllers/instructor-students.controller.js";

import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/role.middleware.js";

import {
  requireInstructorProfile,
  requireCourseOwner,
} from "../middlewares/course-access.middleware.js";

const router = Router();

// Các route chương và bài học giữ nguyên.
router.use("/:courseId/sections", sectionRoutes);

// Tạo khóa học.
router.post(
  "/",
  authenticate,
  authorize("instructor"),
  requireInstructorProfile,
  createCourse
);

// ============================================================
// THỐNG KÊ VÀ DANH SÁCH HỌC VIÊN CỦA GIẢNG VIÊN
// Phải đặt trước route động /:id.
// ============================================================

router.get(
  "/mine/overview",
  authenticate,
  authorize("instructor"),
  getMyOverview
);

router.get(
  "/mine/:courseId/students",
  authenticate,
  authorize("instructor"),
  getMyCourseStudents
);

// Khóa học của giảng viên.
router.get(
  "/mine",
  authenticate,
  authorize("instructor"),
  getMyCourses
);

// Danh sách khóa học.
router.get(
  "/",
  authenticate,
  authorize("student", "instructor", "admin"),
  getCourses
);

// Xuất bản / gỡ xuất bản.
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

// Chi tiết khóa học.
router.get(
  "/:id",
  authenticate,
  authorize("student", "instructor", "admin"),
  getCourseById
);

// Chỉnh sửa khóa học.
router.put(
  "/:id",
  authenticate,
  authorize("instructor"),
  requireCourseOwner,
  updateCourse
);

// Xóa khóa học.
router.delete(
  "/:id",
  authenticate,
  authorize("instructor", "admin"),
  requireCourseOwner,
  deleteCourse
);

export default router;
