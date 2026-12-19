import { Router } from "express";
import {
  getDiscoveryFilters,
  getPublicCourses,
  getPublicCourseById,
  getPublicCurriculum,
  getPublicLessonPreview,
} from "../controllers/discovery.controller.js";

const router = Router();

// Các API khám phá khóa học là public, không yêu cầu access token.
router.get("/filters", getDiscoveryFilters);
router.get("/courses", getPublicCourses);
router.get("/courses/:id", getPublicCourseById);
router.get("/courses/:id/curriculum", getPublicCurriculum);
router.get("/courses/:id/sections/:sectionId/lessons/:lessonId/preview", getPublicLessonPreview);

export default router;
