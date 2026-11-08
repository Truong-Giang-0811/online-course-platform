import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/role.middleware.js";
import {
  enrollFreeCourse,
  checkEnrollment,
  getMyEnrollments,
  getEnrollmentById,
  getEnrollments,
  updateEnrollmentStatus,
  getEnrollmentStats,
} from "../controllers/enrollment.controller.js";

const router = Router();
router.use(authenticate);

// Student APIs.
router.get("/me", authorize("student"), getMyEnrollments);
router.get("/check/:courseId", authorize("student"), checkEnrollment);
router.post("/:courseId", authorize("student"), enrollFreeCourse);

// Admin APIs. Specific routes are registered before /:id.
router.get("/stats", authorize("admin"), getEnrollmentStats);
router.get("/", authorize("admin"), getEnrollments);
router.get("/:id", authorize("student", "admin"), getEnrollmentById);
router.patch("/:id/status", authorize("admin"), updateEnrollmentStatus);

export default router;
