import * as shoppingService from "../services/cart-wishlist.service.js";

const handleError = (res, error) => {
  console.error("Cart/Wishlist Controller Error:", error);
  return res.status(error.statusCode || 500).json({
    success: false,
    message: error.message || "Lỗi máy chủ khi xử lý giỏ hàng/danh sách yêu thích.",
  });
};

export const getCart = async (req, res) => {
  try {
    const data = await shoppingService.getCart(req.user.id);
    return res.status(200).json({ success: true, message: "Lấy giỏ hàng thành công.", data });
  } catch (error) { return handleError(res, error); }
};

export const addToCart = async (req, res) => {
  try {
    const data = await shoppingService.addCourseToCart(req.user.id, req.params.courseId);
    return res.status(200).json({ success: true, message: "Đã thêm khóa học vào giỏ hàng.", data });
  } catch (error) { return handleError(res, error); }
};

export const removeFromCart = async (req, res) => {
  try {
    const data = await shoppingService.removeCourseFromCart(req.user.id, req.params.courseId);
    return res.status(200).json({ success: true, message: "Đã xóa khóa học khỏi giỏ hàng.", data });
  } catch (error) { return handleError(res, error); }
};

export const clearCart = async (req, res) => {
  try {
    const data = await shoppingService.clearCart(req.user.id);
    return res.status(200).json({ success: true, message: "Đã làm trống giỏ hàng.", data });
  } catch (error) { return handleError(res, error); }
};

export const getWishlist = async (req, res) => {
  try {
    const data = await shoppingService.getWishlist(req.user.id);
    return res.status(200).json({ success: true, message: "Lấy danh sách yêu thích thành công.", data });
  } catch (error) { return handleError(res, error); }
};

export const addToWishlist = async (req, res) => {
  try {
    const data = await shoppingService.addCourseToWishlist(req.user.id, req.params.courseId);
    return res.status(200).json({ success: true, message: "Đã thêm khóa học vào danh sách yêu thích.", data });
  } catch (error) { return handleError(res, error); }
};

export const removeFromWishlist = async (req, res) => {
  try {
    const data = await shoppingService.removeCourseFromWishlist(req.user.id, req.params.courseId);
    return res.status(200).json({ success: true, message: "Đã xóa khóa học khỏi danh sách yêu thích.", data });
  } catch (error) { return handleError(res, error); }
};
