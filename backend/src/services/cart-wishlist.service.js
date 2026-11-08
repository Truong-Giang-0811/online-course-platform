import mongoose from "mongoose";
import CartWishlist from "../models/cart-wishlist.model.js";
import Course from "../models/course.model.js";
import Enrollment from "../models/enrollment.model.js";

const fail = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  throw error;
};

const assertId = (id, label) => {
  if (!mongoose.isValidObjectId(id)) fail(`${label} không hợp lệ.`);
};

const ensureShoppingList = async (userId) => {
  try {
    return await CartWishlist.findOneAndUpdate(
      { user: userId },
      { $setOnInsert: { user: userId } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
  } catch (error) {
    // Hai request đầu tiên của cùng tài khoản có thể cùng tạo document.
    if (error?.code === 11000) return CartWishlist.findOne({ user: userId });
    throw error;
  }
};

const loadShoppingList = async (userId) => {
  await ensureShoppingList(userId);
  const record = await CartWishlist.findOne({ user: userId })
    .populate({
      path: "cartItems.course",
      select: "title slug price coverImageUrl status instructor",
      populate: { path: "instructor", select: "fullName avatarUrl" },
    })
    .populate({
      path: "wishlistCourses",
      match: { status: "published" },
      select: "title slug price coverImageUrl status instructor",
      populate: { path: "instructor", select: "fullName avatarUrl" },
    })
    .lean();

  const cartItems = (record?.cartItems || []).filter(
    (item) => item.course && item.course.status === "published" && Number(item.course.price) > 0
  );
  const wishlistCourses = (record?.wishlistCourses || []).filter(Boolean);
  return { cartItems, wishlistCourses };
};

export const getCart = async (userId) => {
  const { cartItems } = await loadShoppingList(userId);
  const items = cartItems.map((item) => ({
    course: item.course,
    addedAt: item.addedAt,
  }));
  const totalAmount = items.reduce((sum, item) => sum + Number(item.course.price || 0), 0);
  return { items, totalItems: items.length, totalAmount };
};

export const getWishlist = async (userId) => {
  const { wishlistCourses } = await loadShoppingList(userId);
  return { items: wishlistCourses, totalItems: wishlistCourses.length };
};

export const addCourseToCart = async (userId, courseId) => {
  assertId(courseId, "courseId");
  const course = await Course.findById(courseId).select("_id title price status").lean();
  if (!course || course.status !== "published") fail("Không tìm thấy khóa học công khai.", 404);
  if (Number(course.price) <= 0) fail("Khóa học miễn phí được đăng ký trực tiếp, không cần thêm vào giỏ hàng.", 409);

  const activeEnrollment = await Enrollment.exists({ student: userId, course: courseId, status: "active" });
  if (activeEnrollment) fail("Bạn đã sở hữu khóa học này rồi.", 409);

  await ensureShoppingList(userId);
  const updated = await CartWishlist.findOneAndUpdate(
    { user: userId, "cartItems.course": { $ne: courseId } },
    { $push: { cartItems: { course: courseId, addedAt: new Date() } } },
    { new: true }
  );
  if (!updated) fail("Khóa học đã có trong giỏ hàng.", 409);
  return getCart(userId);
};

export const removeCourseFromCart = async (userId, courseId) => {
  assertId(courseId, "courseId");
  await CartWishlist.updateOne({ user: userId }, { $pull: { cartItems: { course: courseId } } });
  return getCart(userId);
};

export const clearCart = async (userId) => {
  await CartWishlist.updateOne({ user: userId }, { $set: { cartItems: [] } });
  return getCart(userId);
};

export const addCourseToWishlist = async (userId, courseId) => {
  assertId(courseId, "courseId");
  const course = await Course.findById(courseId).select("_id status").lean();
  if (!course || course.status !== "published") fail("Không tìm thấy khóa học công khai.", 404);
  await ensureShoppingList(userId);
  await CartWishlist.updateOne({ user: userId }, { $addToSet: { wishlistCourses: courseId } });
  return getWishlist(userId);
};

export const removeCourseFromWishlist = async (userId, courseId) => {
  assertId(courseId, "courseId");
  await CartWishlist.updateOne({ user: userId }, { $pull: { wishlistCourses: courseId } });
  return getWishlist(userId);
};
