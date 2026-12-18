
import { Router } from "express";
import lessonRoutes from "./lesson.routes.js";

import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/role.middleware.js";

import {
  requireCourseOwner,
  requireCourseContentAccess,
} from "../middlewares/course-access.middleware.js";

import {
  listSections,
  createSection,
  updateSection,
  deleteSection,
  reorderSections,
} from "../controllers/section.controller.js";

const router = Router({ mergeParams: true });

// Admin được xem chương, không được chỉnh sửa.
router.get(
  "/",
  authenticate,
  authorize("student", "instructor", "admin"),
  requireCourseContentAccess,
  listSections
);

router.use("/:sectionId/lessons", lessonRoutes);

// Chỉ giảng viên sở hữu khóa học.
router.post(
  "/",
  authenticate,
  authorize("instructor"),
  requireCourseOwner,
  createSection
);

router.put(
  "/reorder",
  authenticate,
  authorize("instructor"),
  requireCourseOwner,
  reorderSections
);

router.put(
  "/:sectionId",
  authenticate,
  authorize("instructor"),
  requireCourseOwner,
  updateSection
);

router.delete(
  "/:sectionId",
  authenticate,
  authorize("instructor"),
  requireCourseOwner,
  deleteSection
);

export default router;
