import * as orderService from "../services/order.service.js";

const handleError = (res, error) => {
  console.error("Order Controller Error:", error);
  return res.status(error.statusCode || 500).json({
    success: false,
    message: error.message || "Lỗi máy chủ khi xử lý đơn hàng.",
  });
};

export const createOrder = async (req, res) => {
  try {
    const result = await orderService.createOrderFromCart(req.user.id, req.get("Idempotency-Key"));
    return res.status(result.reused ? 200 : 201).json({
      success: true,
      message: result.reused ? "Đơn hàng đã được tạo trước đó." : "Tạo đơn hàng thành công. Đơn đang chờ thanh toán.",
      data: result.order,
    });
  } catch (error) { return handleError(res, error); }
};

export const getMyOrders = async (req, res) => {
  try {
    const result = await orderService.getMyOrders(req.user.id, req.query);
    return res.status(200).json({ success: true, message: "Lấy lịch sử đơn hàng thành công.", data: result.orders, pagination: result.pagination });
  } catch (error) { return handleError(res, error); }
};

export const getOrder = async (req, res) => {
  try {
    const data = await orderService.getOrderById(req.params.id, req.user);
    return res.status(200).json({ success: true, message: "Lấy chi tiết đơn hàng thành công.", data });
  } catch (error) { return handleError(res, error); }
};

export const cancelMyOrder = async (req, res) => {
  try {
    const data = await orderService.cancelOrder(req.params.id, req.user.id, false);
    return res.status(200).json({ success: true, message: "Hủy đơn hàng thành công.", data });
  } catch (error) { return handleError(res, error); }
};

export const getOrders = async (req, res) => {
  try {
    const result = await orderService.getOrders(req.query);
    return res.status(200).json({ success: true, message: "Lấy danh sách đơn hàng thành công.", data: result.orders, pagination: result.pagination });
  } catch (error) { return handleError(res, error); }
};

export const getOrderStats = async (_req, res) => {
  try {
    const data = await orderService.getOrderStats();
    return res.status(200).json({ success: true, message: "Lấy thống kê đơn hàng thành công.", data });
  } catch (error) { return handleError(res, error); }
};

export const cancelOrderByAdmin = async (req, res) => {
  try {
    const data = await orderService.cancelOrder(req.params.id, req.user.id, true);
    return res.status(200).json({ success: true, message: "Đã hủy đơn hàng.", data });
  } catch (error) { return handleError(res, error); }
};
