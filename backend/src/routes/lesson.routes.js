import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/role.middleware.js";
import {
  requireCourseOwner,
  requireCourseContentAccess,
} from "../middlewares/course-access.middleware.js";
import {
  listLessons,
  getLessonById,
  createLesson,
  updateLesson,
  deleteLesson,
  reorderLessons,
  ingestLessonVideo,
} from "../controllers/lesson.controller.js";

// Kế thừa courseId và sectionId từ các router cha.
const router = Router({ mergeParams: true });

router.get("/", authenticate, authorize("student", "instructor", "admin"), requireCourseContentAccess, listLessons);
router.get("/:lessonId", authenticate, authorize("student", "instructor", "admin"), requireCourseContentAccess, getLessonById);

router.post("/", authenticate, authorize("instructor", "admin"), requireCourseOwner, createLesson);
router.put("/reorder", authenticate, authorize("instructor", "admin"), requireCourseOwner, reorderLessons);
router.post("/:lessonId/ai/ingest", authenticate, authorize("instructor", "admin"), requireCourseOwner, ingestLessonVideo);
router.put("/:lessonId", authenticate, authorize("instructor", "admin"), requireCourseOwner, updateLesson);
router.delete("/:lessonId", authenticate, authorize("instructor", "admin"), requireCourseOwner, deleteLesson);

export default router;
