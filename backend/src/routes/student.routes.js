import { Router } from "express";
import { getStudents, getStudentStats, getStudentById, updateStudent, updateAccountStatus, getStudentCourses } from "../controllers/student.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/role.middleware.js";

const router = Router();

// Chỉ Admin được sử dụng chức năng quản lý học viên.
router.use(authenticate, authorize("admin"));

router.get("/stats", getStudentStats);
router.get("/", getStudents);
router.get("/:id/courses", getStudentCourses);
router.get("/:id", getStudentById);
router.put("/:id", updateStudent);
router.patch("/:id/account-status", updateAccountStatus);

export default router;