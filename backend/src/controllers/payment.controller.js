import * as paymentService from "../services/payment.service.js";

const handleError = (res, error) => {
  if ((error.statusCode || 500) >= 500) {
    console.error("Payment Controller Error:", error);
  }
  return res.status(error.statusCode || 500).json({
    success: false,
    message: error.message || "Lỗi máy chủ khi tạo liên kết thanh toán.",
  });
};


export const getMyPaymentHistory = async (req, res) => {
  try {
    const result = await paymentService.getMyPaymentHistory(req.user.id, req.query);
    return res.status(200).json({
      success: true,
      message: "Lấy lịch sử thanh toán thành công.",
      data: result.payments,
      pagination: result.pagination,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

export const getMyPaymentDetail = async (req, res) => {
  try {
    const data = await paymentService.getMyPaymentById(req.params.paymentId, req.user.id);
    return res.status(200).json({
      success: true,
      message: "Lấy chi tiết giao dịch thành công.",
      data,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

export const getOrderPaymentStatus = async (req, res) => {
  try {
    const data = await paymentService.getPaymentStatusForOrder(req.params.orderId, req.user.id);
    return res.status(200).json({
      success: true,
      message: "Lấy trạng thái thanh toán thành công.",
      data,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

export const createOrderPaymentLink = async (req, res) => {
  try {
    const data = await paymentService.createPaymentLinkForOrder(req.params.orderId, req.user.id);
    return res.status(200).json({
      success: true,
      message: "Tạo liên kết thanh toán thành công.",
      data,
    });
  } catch (error) {
    return handleError(res, error);
  }
};


/**
 * Webhook public từ PayOS. Chữ ký phải được SDK xác minh trước khi
 * chuyển dữ liệu sang tầng service để cập nhật Payment/Order/Enrollment.
 */
export const handlePayOSWebhook = async (req, res) => {
  try {
    const { getPayOSClient } = await import("../integrations/payos/payos.client.js");
    const payOS = getPayOSClient();
    const verifiedData = await payOS.webhooks.verify(req.body);

    // PayOS gửi test webhook khi xác nhận URL trên Dashboard.
    // Test payload cố định: orderCode=123, amount=3000, reference="TF230204212323".
    // Trả 200 ngay để PayOS xác nhận endpoint hoạt động.
    if (
      Number(verifiedData?.orderCode) === 123 &&
      verifiedData?.description === "VQRIO123"
    ) {
      return res.status(200).json({
        success: true,
        message: "Webhook URL xác nhận thành công.",
      });
    }

    const result = await paymentService.handlePayOSWebhook(verifiedData);
    return res.status(200).json({
      success: true,
      message: "Đã tiếp nhận webhook PayOS.",
      data: result,
    });
  } catch (error) {
    const message = String(error?.message || "");
    const statusCode = error.statusCode ||
      (/signature|webhook|checksum|invalid/i.test(message) ? 400 : 500);

    if (statusCode >= 500) {
      console.error("PayOS Webhook Controller Error:", error);
    }

    return res.status(statusCode).json({
      success: false,
      message: statusCode === 400
        ? "Webhook PayOS không hợp lệ."
        : message || "Không thể xử lý webhook PayOS.",
    });
  }
};
