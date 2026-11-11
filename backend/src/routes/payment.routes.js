import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/role.middleware.js";
import { createOrderPaymentLink, handlePayOSWebhook } from "../controllers/payment.controller.js";

const router = Router();

// PayOS gọi server-to-server nên webhook phải public, không yêu cầu JWT.
router.post("/webhook", handlePayOSWebhook);

router.use(authenticate);
router.post("/orders/:orderId/checkout", authorize("student"), createOrderPaymentLink);

export default router;
