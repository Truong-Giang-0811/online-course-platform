import { Router } from "express";
import {
  getInstructors,
  getInstructorById,
  updateInstructor,
  updateApplicationStatus,
  updateAccountStatus,
  getInstructorStats,
} from "../controllers/instructor.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/role.middleware.js";

const router = Router();
router.use(authenticate, authorize("admin"));
router.get("/stats", getInstructorStats);
router.get("/", getInstructors);
router.get("/:id", getInstructorById);
router.put("/:id", updateInstructor);
router.patch("/:id/application-status", updateApplicationStatus);
router.patch("/:id/account-status", updateAccountStatus);
export default router;
