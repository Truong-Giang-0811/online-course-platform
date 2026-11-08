import mongoose from "mongoose";
import Order from "../models/order.model.js";
import CartWishlist from "../models/cart-wishlist.model.js";
import Course from "../models/course.model.js";
import Enrollment from "../models/enrollment.model.js";
import User from "../models/user.model.js";

const fail = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  throw error;
};

const toPage = (value, fallback, max = 100) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? Math.min(parsed, max) : fallback;
};

const orderPopulate = [
  { path: "items.course", select: "title slug coverImageUrl" },
  { path: "user", select: "fullName email" },
];

export const createOrderFromCart = async (userId, idempotencyKey) => {
  if (!idempotencyKey || typeof idempotencyKey !== "string" || idempotencyKey.length > 120) {
    fail("Thiếu hoặc sai Idempotency-Key để tạo đơn hàng an toàn.");
  }

  const previous = await Order.findOne({ user: userId, idempotencyKey }).populate(orderPopulate);
  if (previous) return { order: previous, reused: true };

  const cart = await CartWishlist.findOne({ user: userId }).lean();
  const cartItems = cart?.cartItems || [];
  if (!cartItems.length) fail("Giỏ hàng đang trống.", 409);

  const courseIds = [...new Set(cartItems.map((item) => String(item.course)))];
  if (courseIds.length !== cartItems.length) fail("Giỏ hàng có khóa học trùng lặp. Vui lòng tải lại giỏ hàng.", 409);

  const courses = await Course.find({ _id: { $in: courseIds }, status: "published" })
    .select("_id title price status")
    .lean();
  if (courses.length !== courseIds.length) {
    fail("Một hoặc nhiều khóa học trong giỏ hàng không còn được mở bán. Vui lòng cập nhật giỏ hàng.", 409);
  }

  const invalidPrice = courses.some((course) => !Number.isFinite(Number(course.price)) || Number(course.price) <= 0);
  if (invalidPrice) fail("Đơn hàng chỉ hỗ trợ khóa học có phí.", 409);

  const existingEnrollments = await Enrollment.find({
    student: userId,
    course: { $in: courseIds },
    status: "active",
  }).select("course").lean();
  if (existingEnrollments.length) {
    fail("Bạn đã sở hữu một hoặc nhiều khóa học trong giỏ hàng. Hãy xóa các khóa học đó trước khi tạo đơn.", 409);
  }

  const courseById = new Map(courses.map((course) => [String(course._id), course]));
  const items = courseIds.map((id) => {
    const course = courseById.get(id);
    return { course: course._id, courseTitle: course.title, price: Number(course.price) };
  });
  const totalAmount = items.reduce((sum, item) => sum + item.price, 0);

  let order;
  try {
    order = await Order.create({
      user: userId,
      items,
      totalAmount,
      currency: "VND",
      status: "pending",
      idempotencyKey,
    });
  } catch (error) {
    if (error?.code === 11000) {
      const duplicate = await Order.findOne({ user: userId, idempotencyKey }).populate(orderPopulate);
      if (duplicate) return { order: duplicate, reused: true };
    }
    throw error;
  }

  // Chỉ xóa các khóa học đã snapshot; các mục được thêm vào giỏ trong lúc checkout vẫn được giữ lại.
  await CartWishlist.updateOne(
    { user: userId },
    { $pull: { cartItems: { course: { $in: courseIds } } } }
  );

  await order.populate(orderPopulate);
  return { order, reused: false };
};

export const getMyOrders = async (userId, query = {}) => {
  const page = toPage(query.page, 1);
  const limit = toPage(query.limit, 10, 50);
  const filter = { user: userId };
  if (["pending", "paid", "cancelled"].includes(query.status)) filter.status = query.status;

  const [orders, total] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate(orderPopulate).lean(),
    Order.countDocuments(filter),
  ]);
  return { orders, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
};

export const getOrderById = async (orderId, requester) => {
  if (!mongoose.isValidObjectId(orderId)) fail("Mã đơn hàng không hợp lệ.");
  const order = await Order.findById(orderId).populate(orderPopulate).lean();
  if (!order) fail("Không tìm thấy đơn hàng.", 404);
  const ownerId = order.user?._id ? String(order.user._id) : String(order.user);
  if (requester.role !== "admin" && ownerId !== String(requester.id)) fail("Bạn không có quyền xem đơn hàng này.", 403);
  return order;
};

export const cancelOrder = async (orderId, userId, isAdmin = false) => {
  if (!mongoose.isValidObjectId(orderId)) fail("Mã đơn hàng không hợp lệ.");
  const filter = { _id: orderId, status: "pending" };
  if (!isAdmin) filter.user = userId;
  const order = await Order.findOneAndUpdate(
    filter,
    { $set: { status: "cancelled", cancelledAt: new Date() } },
    { new: true, runValidators: true }
  ).populate(orderPopulate);
  if (order) return order;

  const existing = await Order.findById(orderId).select("user status").lean();
  if (!existing) fail("Không tìm thấy đơn hàng.", 404);
  if (!isAdmin && String(existing.user) !== String(userId)) fail("Bạn không có quyền hủy đơn hàng này.", 403);
  if (existing.status !== "pending") fail("Chỉ có thể hủy đơn hàng đang chờ thanh toán.", 409);
  fail("Không thể hủy đơn hàng. Vui lòng thử lại.", 409);
};

export const getOrders = async (query = {}) => {
  const page = toPage(query.page, 1);
  const limit = toPage(query.limit, 10, 100);
  const filter = {};
  if (["pending", "paid", "cancelled"].includes(query.status)) filter.status = query.status;
  if (query.search?.trim()) {
    const search = query.search.trim().slice(0, 100);
    const users = await User.find({
      $or: [{ fullName: { $regex: search, $options: "i" } }, { email: { $regex: search, $options: "i" } }],
    }).select("_id").limit(100).lean();
    const alternatives = [{ user: { $in: users.map((user) => user._id) } }];
    if (mongoose.isValidObjectId(search)) alternatives.push({ _id: search });
    filter.$or = alternatives;
  }
  const [orders, total] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate(orderPopulate).lean(),
    Order.countDocuments(filter),
  ]);
  return { orders, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
};

export const getOrderStats = async () => {
  const [summary] = await Order.aggregate([
    { $group: {
      _id: null,
      totalOrders: { $sum: 1 },
      pendingOrders: { $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] } },
      paidOrders: { $sum: { $cond: [{ $eq: ["$status", "paid"] }, 1, 0] } },
      cancelledOrders: { $sum: { $cond: [{ $eq: ["$status", "cancelled"] }, 1, 0] } },
      paidRevenue: { $sum: { $cond: [{ $eq: ["$status", "paid"] }, "$totalAmount", 0] } },
    } },
  ]);
  return summary || { totalOrders: 0, pendingOrders: 0, paidOrders: 0, cancelledOrders: 0, paidRevenue: 0 };
};
