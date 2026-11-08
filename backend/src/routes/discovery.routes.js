import { Router } from "express";
import {
  getDiscoveryFilters,
  getPublicCourses,
  getPublicCourseById,
} from "../controllers/discovery.controller.js";

const router = Router();

// Các API khám phá khóa học là public, không yêu cầu access token.
router.get("/filters", getDiscoveryFilters);
router.get("/courses", getPublicCourses);
router.get("/courses/:id", getPublicCourseById);

export default router;
