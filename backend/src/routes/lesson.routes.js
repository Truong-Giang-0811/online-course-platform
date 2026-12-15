import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/role.middleware.js";
import {
  requireCourseOwner,
  requireCourseContentAccess,
} from "../middlewares/course-access.middleware.js";
import lessonCommentRoutes from "./lesson-comments.routes.js";
import { assertUnlockedLesson } from "../services/learning-progress.service.js";
import {
  listLessons,
  getLessonById,
  createLesson,
  updateLesson,
  deleteLesson,
  reorderLessons,
  ingestLessonVideo,
  getModeration,
  retryModeration,
  reviewModeration,
  chatAboutLesson,
} from "../controllers/lesson.controller.js";

const requireUnlockedLesson = async (req, res, next) => {
  if (req.user.role !== "student") return next();

  try {
    await assertUnlockedLesson(req.user.id, req.params.courseId, req.params.lessonId);
    return next();
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode ? error.message : "Không thể kiểm tra quyền mở bài học.",
    });
  }
};

// Kế thừa courseId và sectionId từ các router cha.
const router = Router({ mergeParams: true });
router.use("/:lessonId/comments", lessonCommentRoutes);

router.get("/", authenticate, authorize("student", "instructor", "admin"), requireCourseContentAccess, listLessons);
router.get("/:lessonId", authenticate, authorize("student", "instructor", "admin"), requireCourseContentAccess, requireUnlockedLesson, getLessonById);


router.post("/", authenticate, authorize("instructor"), requireCourseOwner, createLesson);
router.put("/reorder", authenticate, authorize("instructor"), requireCourseOwner, reorderLessons);
router.post("/:lessonId/ai/ingest", authenticate, authorize("instructor"), requireCourseOwner, ingestLessonVideo);
router.post("/:lessonId/ai/chat", authenticate, authorize("student"), requireCourseContentAccess, chatAboutLesson);
router.get("/:lessonId/ai/moderation", authenticate, authorize("instructor", "admin"), requireCourseOwner, getModeration);
router.post("/:lessonId/ai/moderation", authenticate, authorize("instructor", "admin"), requireCourseOwner, retryModeration);
router.patch("/:lessonId/moderation", authenticate, authorize("admin"), requireCourseOwner, reviewModeration);
router.put("/:lessonId", authenticate, authorize("instructor"), requireCourseOwner, updateLesson);
router.delete("/:lessonId", authenticate, authorize("instructor"), requireCourseOwner, deleteLesson);


export default router;
