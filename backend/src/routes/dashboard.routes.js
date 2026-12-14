import { Router } from "express";
import { getAdminDashboard } from "../controllers/dashboard.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/role.middleware.js";

const router = Router();

router.use(authenticate, authorize("admin"));

router.get("/admin", getAdminDashboard);

export default router;