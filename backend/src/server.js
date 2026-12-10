import express from "express";
import dotenv from "dotenv";
import helmet from "helmet";
import connectDB from "./libs/db.js";
import authRoutes from "./routes/auth.routes.js";
import courseRoutes from "./routes/course.routes.js";
import categoryRoutes from "./routes/category.routes.js";
import uploadRoutes from "./routes/upload.routes.js";
import tagRoutes from "./routes/tag.routes.js";
import instructorRoutes from "./routes/instructor.routes.js";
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



dotenv.config();

const app = express();
const PORT = process.env.PORT || 5001;

// App chạy sau Cloudflare Tunnel: tin 1 proxy để req.ip là IP thật của người dùng (cần cho rate limit, log).
app.set("trust proxy", 1);
app.disable("x-powered-by");

app.use(helmet());
app.use(securityLogger);
app.use("/api", apiLimiter);

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use(rejectMongoOperators);

app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "API is running.",
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/courses", courseRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/uploads", uploadRoutes);
app.use("/api/tags", tagRoutes);
app.use("/api/instructors", instructorRoutes);
app.use("/api/discovery", discoveryRoutes);
app.use("/api/enrollments", enrollmentRoutes);
app.use("/api", cartWishlistRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/payments", paymentRoutes);

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Không tìm thấy endpoint: ${req.method} ${req.originalUrl}`,
  });
});

app.use(errorHandler);

const startServer = async () => {
  await connectDB();

  // Chỉ nhận kết nối trong máy: mọi request phải đi qua Cloudflare Tunnel, không ai gọi thẳng được để giả X-Forwarded-For.
  app.listen(PORT, "127.0.0.1", () => {
    console.log(`Server is running at http://127.0.0.1:${PORT}`);
  });
};

startServer();
