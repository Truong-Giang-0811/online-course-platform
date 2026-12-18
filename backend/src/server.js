
import express from "express";
import dotenv from "dotenv";
import helmet from "helmet";
import connectDB from "./libs/db.js";

import authRoutes from "./routes/auth.routes.js";
import profileRoutes from "./routes/profile.routes.js";
import courseRoutes from "./routes/course.routes.js";
import categoryRoutes from "./routes/category.routes.js";
import uploadRoutes from "./routes/upload.routes.js";
import tagRoutes from "./routes/tag.routes.js";
import instructorRoutes from "./routes/instructor.routes.js";
import studentRoutes from "./routes/student.routes.js";
import discoveryRoutes from "./routes/discovery.routes.js";
import enrollmentRoutes from "./routes/enrollment.routes.js";
import cartWishlistRoutes from "./routes/cart-wishlist.routes.js";
import orderRoutes from "./routes/order.routes.js";
import paymentRoutes from "./routes/payment.routes.js";
import {
  apiLimiter,
  errorHandler,
  rejectMongoOperators,
  securityLogger,
} from "./middlewares/security.middleware.js";
import { startCourseModerationWorker } from "./services/course-moderation.service.js";
import learningProgressRoutes from "./routes/learning-progress.routes.js";
import dashboardRoutes from "./routes/dashboard.routes.js";
import chatRoutes from "./routes/chat.routes.js";
import { createServer } from "node:http";
import { initChatSocket } from "./sockets/chat.socket.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5001;

// App chạy sau Cloudflare Tunnel: tin 1 proxy để req.ip là IP thật của người dùng (cần cho rate limit, log).
app.set("trust proxy", 1);
app.disable("x-powered-by");

const httpServer = createServer(app);

initChatSocket(httpServer);

// ============================================================
// MIDDLEWARES
// ============================================================

app.use(helmet());
app.use(securityLogger);
app.use("/api", apiLimiter);

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use(rejectMongoOperators);

// ============================================================
// HEALTH CHECK
// ============================================================

app.get("/api/health", (req, res) => {
  return res.status(200).json({
    success: true,
    message: "API is running.",
  });
});

// ============================================================
// API ROUTES
// ============================================================

// Đăng ký, đăng nhập, quản lý phiên.
app.use("/api/auth", authRoutes);

// Hồ sơ cá nhân của người dùng đã đăng nhập.
app.use("/api/profile", profileRoutes);

// Khóa học, chương, bài học.
app.use("/api/courses", courseRoutes);

// Danh mục và thẻ khóa học.
app.use("/api/categories", categoryRoutes);
app.use("/api/tags", tagRoutes);

// Upload tài nguyên.
app.use("/api/uploads", uploadRoutes);

// Quản lý giảng viên - HV
app.use("/api/instructors", instructorRoutes);
app.use("/api/students", studentRoutes);

// Khám phá khóa học công khai.
app.use("/api/discovery", discoveryRoutes);

// Đăng ký học.
app.use("/api/enrollments", enrollmentRoutes);

// Giỏ hàng và yêu thích.
app.use("/api", cartWishlistRoutes);

// Đơn hàng và thanh toán.
app.use("/api/orders", orderRoutes);
app.use("/api/payments", paymentRoutes);

app.use("/api/learning-progress", learningProgressRoutes);

app.use("/api/dashboard", dashboardRoutes);

// Nhắn tin giữa giảng viên và học viên.
app.use("/api/chat", chatRoutes);
// ============================================================
// 404
// ============================================================

app.use((req, res) => {
  return res.status(404).json({
    success: false,
    message:
      `Không tìm thấy endpoint: ${req.method} ${req.originalUrl}`,
  });
});

app.use(errorHandler);

const startServer = async () => {
  try {
    await connectDB();
    await startCourseModerationWorker();

    // Chỉ nhận kết nối trong máy: mọi request phải đi qua Cloudflare Tunnel, không ai gọi thẳng được để giả X-Forwarded-For.
    httpServer.listen(PORT, "127.0.0.1", () => {
      console.log(`Server is running at http://127.0.0.1:${PORT}`);
      console.log("Socket.IO Chat Server is ready.");
    });
  } catch (error) {
    console.error("Không thể khởi động Backend:", error);
    process.exit(1);
  }
};

startServer();
