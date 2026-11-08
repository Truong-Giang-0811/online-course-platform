import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/role.middleware.js";
import {
  createOrder,
  getMyOrders,
  getOrder,
  cancelMyOrder,
  getOrders,
  getOrderStats,
  cancelOrderByAdmin,
} from "../controllers/order.controller.js";

const router = Router();
router.use(authenticate);

// Student: checkout from the server-side cart; never accept client-supplied prices/items.
router.post("/", authorize("student"), createOrder);
router.get("/me", authorize("student"), getMyOrders);
router.get("/me/:id", authorize("student"), getOrder);
router.patch("/me/:id/cancel", authorize("student"), cancelMyOrder);

// Admin: order oversight. Payment transitions remain owned by Phase 11.
router.get("/stats", authorize("admin"), getOrderStats);
router.get("/", authorize("admin"), getOrders);
router.get("/:id", authorize("admin"), getOrder);
router.patch("/:id/cancel", authorize("admin"), cancelOrderByAdmin);

export default router;
