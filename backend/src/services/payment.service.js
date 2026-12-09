import mongoose from "mongoose";
import { randomInt } from "node:crypto";
import Order from "../models/order.model.js";
import Payment from "../models/payment.model.js";
import { getPayOSClient, getPayOSRedirectUrls } from "../integrations/payos/payos.client.js";

const fail = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  throw error;
};

const toPublicPayment = (payment) => ({
  id: payment._id,
  orderId: payment.order,
  provider: payment.provider,
  orderCode: payment.orderCode,
  paymentLinkId: payment.paymentLinkId,
  checkoutUrl: payment.checkoutUrl,
  amount: payment.amount,
  currency: payment.currency,
  status: payment.status,
  createdAt: payment.createdAt,
});

const createPendingPayment = async ({ order, userId }) => {
  // PayOS orderCode là số nguyên; dùng khoảng số dương an toàn cho API.
  // Unique partial index trên (provider, orderCode) là lớp bảo vệ cuối cùng.
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const orderCode = randomInt(100_000_000, 2_147_483_647);
    try {
      return await Payment.create({
        order: order._id,
        user: userId,
        provider: "payos",
        orderCode,
        amount: order.totalAmount,
        currency: order.currency || "VND",
        status: "pending",
      });
    } catch (error) {
      if (error?.code === 11000 && attempt < 4) continue;
      throw error;
    }
  }
  fail("Không thể tạo mã thanh toán duy nhất. Vui lòng thử lại.", 503);
};

/**
 * Tạo PayOS payment link cho Order đang pending.
 * Giá trị tiền và danh sách sản phẩm luôn lấy từ Order snapshot trong DB,
 * không nhận amount/items từ request body của client.
 */
export const createPaymentLinkForOrder = async (orderId, userId) => {
  if (!mongoose.isValidObjectId(orderId)) fail("Mã đơn hàng không hợp lệ.");

  const order = await Order.findOne({ _id: orderId, user: userId }).lean();
  if (!order) fail("Không tìm thấy đơn hàng.", 404);
  if (order.status === "paid") fail("Đơn hàng đã được thanh toán.", 409);
  if (order.status !== "pending") fail("Chỉ có thể thanh toán đơn hàng đang chờ thanh toán.", 409);

  const existingPayment = await Payment.findOne({
    order: order._id,
    provider: "payos",
    status: "pending",
  }).sort({ createdAt: -1 });

  // Retry request sau khi API đã tạo link thành công: trả lại link cũ,
  // tránh tạo nhiều payment link cho cùng một lần checkout.
  if (existingPayment?.checkoutUrl) return toPublicPayment(existingPayment);

  // Một request khác có thể đang gọi PayOS. Không tạo request song song.
  if (existingPayment && !existingPayment.checkoutUrl) {
    const pendingAge = Date.now() - new Date(existingPayment.createdAt).getTime();
    if (pendingAge < 2 * 60 * 1000) {
      fail("Yêu cầu thanh toán đang được xử lý. Vui lòng thử lại sau ít phút.", 409);
    }
    // Khôi phục trường hợp tiến trình backend bị dừng giữa lúc tạo Payment
    // và nhận kết quả từ PayOS, khiến bản ghi pending không có checkoutUrl.
    existingPayment.status = "failed";
    existingPayment.failureReason = "Payment link creation timed out before a checkout URL was saved.";
    await existingPayment.save();
  }

  const amount = Number(order.totalAmount);
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    fail("Tổng tiền đơn hàng không hợp lệ để thanh toán qua PayOS.", 409);
  }
  if (order.currency && order.currency !== "VND") {
    fail("PayOS hiện chỉ hỗ trợ thanh toán bằng VND.", 409);
  }

  const items = (order.items || []).map((item) => ({
    name: String(item.courseTitle || "Khoa hoc OrbitLearn").trim().slice(0, 100),
    quantity: 1,
    price: Number(item.price),
  }));
  const itemTotal = items.reduce((sum, item) => sum + item.price, 0);
  if (
    !items.length ||
    items.some((item) => !Number.isSafeInteger(item.price) || item.price <= 0) ||
    itemTotal !== amount
  ) {
    fail("Dữ liệu sản phẩm hoặc tổng tiền trong đơn hàng không hợp lệ.", 409);
  }

  const payment = await createPendingPayment({ order, userId });

  try {
    const payOS = getPayOSClient();
    const { returnUrl: baseReturnUrl, cancelUrl: baseCancelUrl } = getPayOSRedirectUrls();
    // Gắn orderId vào URL điều hướng để frontend có thể truy vấn trạng thái
    // đơn hàng từ backend sau khi PayOS redirect về OrbitLearn.
    const returnUrl = new URL(baseReturnUrl);
    returnUrl.searchParams.set("orderId", String(order._id));
    returnUrl.searchParams.set("paymentResult", "return");
    const cancelUrl = new URL(baseCancelUrl);
    cancelUrl.searchParams.set("orderId", String(order._id));
    cancelUrl.searchParams.set("paymentResult", "cancel");

    const paymentLink = await payOS.paymentRequests.create({
      orderCode: payment.orderCode,
      amount,
      description: `OL${String(payment.orderCode).slice(-7)}`,
      items,
      cancelUrl: cancelUrl.toString(),
      returnUrl: returnUrl.toString(),
      expiredAt: Math.floor(Date.now() / 1000) + 15 * 60,
    });

    if (!paymentLink?.checkoutUrl || !paymentLink?.paymentLinkId) {
      throw new Error("PayOS không trả về checkoutUrl hoặc paymentLinkId hợp lệ.");
    }

    payment.paymentLinkId = String(paymentLink.paymentLinkId);
    payment.checkoutUrl = String(paymentLink.checkoutUrl);
    payment.rawResponse = paymentLink;
    await payment.save();

    return toPublicPayment(payment);
  } catch (error) {
    payment.status = "failed";
    payment.failureReason = String(error?.message || "PayOS create payment link failed").slice(0, 2000);
    await payment.save().catch((saveError) => {
      console.error("Không thể cập nhật trạng thái Payment sau lỗi PayOS:", saveError.message);
    });

    console.error("PayOS create payment link error:", error?.message || error);
    fail("Không thể tạo liên kết thanh toán. Vui lòng thử lại.", 502);
  }
};


/**
 * Trả trạng thái Order và lần Payment gần nhất cho chủ đơn hàng.
 * Dùng cho trang kết quả thanh toán; không thay thế xác minh Webhook.
 */
export const getPaymentStatusForOrder = async (orderId, userId) => {
  if (!mongoose.isValidObjectId(orderId)) fail("Mã đơn hàng không hợp lệ.");

  const order = await Order.findOne({ _id: orderId, user: userId })
    .select("_id status totalAmount currency paidAt cancelledAt createdAt")
    .lean();
  if (!order) fail("Không tìm thấy đơn hàng.", 404);

  const payment = await Payment.findOne({ order: order._id, provider: "payos" })
    .sort({ createdAt: -1 })
    .select("_id orderCode paymentLinkId amount currency status paidAt failureReason createdAt")
    .lean();

  return { order, payment };
};

/**
 * Xử lý dữ liệu webhook đã được PayOS SDK xác minh chữ ký.
 * Chỉ giao dịch có transaction code "00" mới được đánh dấu đã thanh toán.
 */
export const handlePayOSWebhook = async (webhookData) => {
  const orderCode = Number(webhookData?.orderCode);
  const amount = Number(webhookData?.amount);
  const paymentLinkId = String(webhookData?.paymentLinkId || "").trim();
  const reference = String(webhookData?.reference || "").trim();
  const transactionCode = String(webhookData?.code || "").trim();

  if (!Number.isSafeInteger(orderCode) || orderCode <= 0) {
    fail("Webhook PayOS thiếu orderCode hợp lệ.", 400);
  }

  // Các callback không phải giao dịch thành công được xác minh và ACK,
  // nhưng không làm thay đổi trạng thái Payment/Order.
  if (transactionCode !== "00") {
    return { processed: false, reason: "transaction_not_successful" };
  }

  if (!Number.isSafeInteger(amount) || amount <= 0 || !reference) {
    fail("Webhook PayOS thiếu amount hoặc reference hợp lệ.", 400);
  }

  const payment = await Payment.findOne({ provider: "payos", orderCode });
  if (!payment) {
    // PayOS gửi webhook mẫu khi xác nhận/cập nhật webhook URL. Mẫu này có
    // chữ ký hợp lệ nhưng orderCode không tồn tại trong DB OrbitLearn.
    // ACK 2xx để PayOS xác nhận endpoint; tuyệt đối không tạo Order/Payment
    // hoặc Enrollment từ một mã đơn hàng không được hệ thống khởi tạo.
    console.warn("PayOS webhook ignored: no local Payment for orderCode", orderCode);
    return {
      processed: false,
      ignored: true,
      reason: "payment_not_found",
      orderCode,
    };
  }
  if (Number(payment.amount) !== amount) {
    fail("Số tiền webhook không khớp với Payment.", 409);
  }
  if (payment.paymentLinkId && paymentLinkId && payment.paymentLinkId !== paymentLinkId) {
    fail("paymentLinkId webhook không khớp với Payment.", 409);
  }

  const order = await Order.findById(payment.order);
  if (!order) fail("Không tìm thấy Order của Payment.", 404);
  if (Number(order.totalAmount) !== amount || (order.currency || "VND") !== "VND") {
    fail("Thông tin số tiền hoặc đơn vị tiền tệ không khớp với Order.", 409);
  }

  const wasAlreadyPaid = payment.status === "paid";
  if (!wasAlreadyPaid) {
    payment.status = "paid";
    payment.paidAt = payment.paidAt || new Date();
    payment.transactionReference = reference;
    payment.providerTransactionId = reference;
    payment.failureReason = "";
    payment.rawResponse = webhookData;
    await payment.save();
  } else if (payment.providerTransactionId && payment.providerTransactionId !== reference) {
    fail("Payment đã gắn với mã giao dịch PayOS khác.", 409);
  }

  if (order.status !== "paid") {
    order.status = "paid";
    order.paidAt = order.paidAt || payment.paidAt || new Date();
    order.cancelledAt = null;
    await order.save();
  }

  // Import động tránh phụ thuộc vòng giữa payment và enrollment services.
  const { grantEnrollmentsForPaidOrder } = await import("./enrollment.service.js");
  const enrollments = await grantEnrollmentsForPaidOrder(order._id);

  return {
    processed: true,
    duplicate: wasAlreadyPaid,
    paymentId: payment._id,
    orderId: order._id,
    enrollmentCount: enrollments.length,
  };
};


const toPage = (value, fallback, max) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? Math.min(parsed, max) : fallback;
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const studentPaymentFields = [
  "_id", "order", "user", "provider", "orderCode", "paymentLinkId",
  "providerTransactionId", "transactionReference", "amount", "currency",
  "status", "paidAt", "failureReason", "createdAt", "updatedAt",
].join(" ");

const studentOrderPopulate = {
  path: "order",
  select: "_id status totalAmount currency createdAt paidAt items.courseTitle items.price",
};

/** Danh sách giao dịch của chính học viên, hỗ trợ lọc/tìm kiếm và phân trang. */
export const getMyPaymentHistory = async (userId, query = {}) => {
  const page = toPage(query.page, 1, 1_000_000);
  const limit = toPage(query.limit, 10, 50);
  const filter = { user: userId };

  if (["pending", "paid", "failed", "cancelled"].includes(query.status)) {
    filter.status = query.status;
  }

  const search = String(query.search || "").trim().slice(0, 100);
  if (search) {
    const alternatives = [];
    if (/^\d+$/.test(search)) alternatives.push({ orderCode: Number(search) });
    const safeSearch = escapeRegex(search);
    alternatives.push(
      { transactionReference: { $regex: safeSearch, $options: "i" } },
      { providerTransactionId: { $regex: safeSearch, $options: "i" } },
      { paymentLinkId: { $regex: safeSearch, $options: "i" } },
    );
    if (mongoose.isValidObjectId(search)) alternatives.push({ order: search });
    filter.$or = alternatives;
  }

  const [payments, total] = await Promise.all([
    Payment.find(filter)
      .select(studentPaymentFields)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate(studentOrderPopulate)
      .lean(),
    Payment.countDocuments(filter),
  ]);

  return {
    payments,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};

/** Chi tiết một giao dịch; điều kiện user ngăn truy cập giao dịch của người khác. */
export const getMyPaymentById = async (paymentId, userId) => {
  if (!mongoose.isValidObjectId(paymentId)) fail("Mã giao dịch không hợp lệ.");

  const payment = await Payment.findOne({ _id: paymentId, user: userId })
    .select(studentPaymentFields)
    .populate(studentOrderPopulate)
    .lean();

  if (!payment) fail("Không tìm thấy giao dịch.", 404);
  return payment;
};
