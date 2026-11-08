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

// mergeParams để kế thừa :courseId từ /api/courses/:courseId/sections.
const router = Router({ mergeParams: true });

// Student có Enrollment active được đọc nội dung; Instructor/Admin giữ quyền quản lý.
router.get("/", authenticate, authorize("student", "instructor", "admin"), requireCourseContentAccess, listSections);
router.use("/:sectionId/lessons", lessonRoutes);

router.post("/", authenticate, authorize("instructor", "admin"), requireCourseOwner, createSection);
router.put("/reorder", authenticate, authorize("instructor", "admin"), requireCourseOwner, reorderSections);
router.put("/:sectionId", authenticate, authorize("instructor", "admin"), requireCourseOwner, updateSection);
router.delete("/:sectionId", authenticate, authorize("instructor", "admin"), requireCourseOwner, deleteSection);

export default router;
