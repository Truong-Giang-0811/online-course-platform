import mongoose from "mongoose";
import { randomInt, randomUUID } from "node:crypto";
import Order from "../models/order.model.js";
import Payment from "../models/payment.model.js";
import Enrollment from "../models/enrollment.model.js";
import { getPayOSClient, getPayOSRedirectUrls } from "../integrations/payos/payos.client.js";

const fail = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  throw error;
};

const LINK_TTL_MS = 15 * 60 * 1000;
const LOCK_TTL_MS = 5 * 60 * 1000;
const PAYOS_OPTIONS = { timeout: 15000, maxRetries: 0 };

// Serialize checkout and cancellation for the same order, including across processes.
const withPaymentOperation = async (filter, action, skipBusy = false) => {
  const token = randomUUID();
  const now = new Date();
  const order = await Order.findOneAndUpdate({
    ...filter,
    $or: [{ paymentOperationUntil: null }, { paymentOperationUntil: { $lte: now } }],
  }, { $set: {
    paymentOperationToken: token,
    paymentOperationUntil: new Date(now.getTime() + LOCK_TTL_MS),
  } }, { returnDocument: "after", timestamps: false }).lean();

  if (!order) {
    if (!await Order.exists(filter)) fail("Không tìm thấy đơn hàng.", 404);
    if (skipBusy) return null;
    fail("Đơn hàng đang được xử lý. Vui lòng thử lại sau ít giây.", 409);
  }

  const renew = async () => {
    const result = await Order.updateOne({ _id: order._id, paymentOperationToken: token }, {
      $set: { paymentOperationUntil: new Date(Date.now() + LOCK_TTL_MS) },
    }, { timestamps: false });
    if (!result.matchedCount) fail("Đơn hàng đang được xử lý bởi yêu cầu khác.", 409);
  };

  try {
    return await action(order, renew);
  } finally {
    await Order.updateOne({ _id: order._id, paymentOperationToken: token }, {
      $set: { paymentOperationToken: null, paymentOperationUntil: null },
    }, { timestamps: false });
  }
};

const toPublicPayment = (payment) => ({
  id: payment._id,
  orderId: payment.order,
  provider: payment.provider,
  orderCode: payment.orderCode,
  paymentLinkId: payment.paymentLinkId,
  checkoutUrl: payment.status === "pending" ? payment.checkoutUrl : "",
  amount: payment.amount,
  currency: payment.currency,
  status: payment.status,
  expiresAt: payment.expiresAt,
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
        expiresAt: new Date(Date.now() + LINK_TTL_MS),
      });
    } catch (error) {
      if (error?.code === 11000 && attempt < 4) continue;
      throw error;
    }
  }
  fail("Không thể tạo mã thanh toán duy nhất. Vui lòng thử lại.", 503);
};

const expiryFor = (payment) => payment.expiresAt
  ? new Date(payment.expiresAt).getTime()
  : Number(payment.rawResponse?.expiredAt) > 0
    ? Number(payment.rawResponse.expiredAt) * 1000
    : new Date(payment.createdAt).getTime() + LINK_TTL_MS;

const completeEnrollment = async (order) => {
  if (order.enrollmentsGrantedAt) return;
  // Existing paid orders may already have enrollments which an admin later revoked.
  const courses = [...new Set(order.items.map((item) => String(item.course)))];
  const legacyPaidOrder = !Object.hasOwn(order, "enrollmentsGrantedAt");
  const alreadyGranted = legacyPaidOrder && await Enrollment.countDocuments({ student: order.user, course: { $in: courses } }) === courses.length;
  if (!alreadyGranted) {
    const { grantEnrollmentsForPaidOrder } = await import("./enrollment.service.js");
    await grantEnrollmentsForPaidOrder(order._id);
  }
  await Order.updateOne({ _id: order._id, status: "paid", enrollmentsGrantedAt: null }, {
    $set: { enrollmentsGrantedAt: new Date() },
  });
};

const settlePayment = async (payment, order, reference, rawResponse, paymentLinkId) => {
  if (Number(order.totalAmount) !== Number(payment.amount) || (order.currency || "VND") !== "VND") {
    fail("Thông tin số tiền hoặc đơn vị tiền tệ không khớp với Order.", 409);
  }
  const paidAt = new Date();
  const updated = await Payment.findOneAndUpdate({ _id: payment._id, status: { $ne: "paid" } }, {
    $set: {
      status: "paid", paidAt, transactionReference: reference, providerTransactionId: reference,
      failureReason: "", rawResponse, providerResolvedAt: paidAt,
      ...(paymentLinkId ? { paymentLinkId } : {}),
    },
  }, { returnDocument: "after" });
  const confirmed = updated || await Payment.findById(payment._id);
  if (!confirmed || (confirmed.providerTransactionId && confirmed.providerTransactionId !== reference)) {
    fail("Payment đã gắn với mã giao dịch PayOS khác.", 409);
  }

  // A verified receipt remains valid even if an older client cancelled the local order.
  await Order.updateOne({ _id: order._id, status: { $ne: "paid" } }, {
    $set: { status: "paid", paidAt: confirmed.paidAt || paidAt, cancelledAt: null, enrollmentsGrantedAt: null },
  });
  const paidOrder = await Order.findById(order._id).lean();
  await completeEnrollment(paidOrder);
  return { payment: confirmed, duplicate: !updated };
};

const validateProviderLink = (payment, link) => {
  if (!link || Number(link.orderCode) !== payment.orderCode || Number(link.amount) !== payment.amount ||
      !link.id || (payment.paymentLinkId && link.id !== payment.paymentLinkId) ||
      !Number.isSafeInteger(link.amountPaid) || link.amountPaid < 0) {
    fail("Thông tin giao dịch từ PayOS không khớp với đơn hàng.", 502);
  }
};

const confirmProviderPayment = async (payment, order, link) => {
  const reference = Array.isArray(link.transactions) && link.transactions.find((item) => item.reference)?.reference;
  if (link.amountPaid < payment.amount || link.amountRemaining !== 0 || !reference) {
    fail("PayOS chưa cung cấp đủ thông tin xác nhận thanh toán.", 409);
  }
  return (await settlePayment(payment, order, reference, link, link.id)).payment;
};

const completeRecordedPayment = async (payment, order) => (await settlePayment(
  payment, order, payment.providerTransactionId || payment.transactionReference,
  payment.rawResponse, payment.paymentLinkId,
)).payment;

const closePayment = async (payment, status, reason, link) => {
  await Payment.updateOne({ _id: payment._id, status: { $ne: "paid" } }, {
    $set: { status, failureReason: reason, providerResolvedAt: new Date(),
      ...(link ? { rawResponse: link, paymentLinkId: link.id } : {}) },
  });
};

// Check open attempts against the signed PayOS API before replacing or cancelling them.
// A legacy failed attempt may have been created remotely before its response was lost.
const reconcilePayments = async (order, mode, renew) => {
  const attempts = await Payment.find({ order: order._id, provider: "payos", $or: [
    { status: "paid" }, { status: "pending" }, { status: "failed", providerResolvedAt: null },
  ] }).sort({ createdAt: -1 });

  const recordedPaid = attempts.find((payment) => payment.status === "paid");
  if (recordedPaid) {
    return { paid: await completeRecordedPayment(recordedPaid, order) };
  }
  if (!attempts.length) return {};

  const payOS = getPayOSClient();
  let reusable = null;
  for (const payment of attempts) {
    await renew();
    let link;
    try {
      link = await payOS.paymentRequests.get(payment.orderCode, PAYOS_OPTIONS);
    } catch (error) {
      // If creation was interrupted, retry the same orderCode instead of creating another link.
      if (mode === "checkout" && !payment.checkoutUrl && !payment.paymentLinkId && attempts.length === 1) {
        return { unconfirmed: payment };
      }
      if (error.status === 404 && !payment.paymentLinkId && !payment.checkoutUrl &&
          Date.now() - new Date(payment.updatedAt || payment.createdAt).getTime() >= 120000) {
        await closePayment(payment, "failed", "PayOS không tìm thấy liên kết thanh toán.");
        continue;
      }
      fail("Chưa thể xác minh giao dịch trước đó với PayOS. Vui lòng thử lại sau.", 502);
    }
    validateProviderLink(payment, link);
    if (link.status === "PAID") return { paid: await confirmProviderPayment(payment, order, link) };

    if (link.amountPaid > 0 || ["UNDERPAID", "PROCESSING"].includes(link.status)) {
      if (mode === "status") continue;
      fail("PayOS đang xử lý giao dịch hoặc đã ghi nhận một phần tiền. Vui lòng kiểm tra lại trạng thái trước khi thanh toán hoặc hủy.", 409);
    }

    const expired = expiryFor(payment) <= Date.now();
    if (mode !== "status" && link.status === "PENDING" &&
        (mode === "cancel" || expired || !payment.checkoutUrl || reusable)) {
      await renew();
      try {
        link = await payOS.paymentRequests.cancel(payment.orderCode, "Huy lien ket thanh toan", PAYOS_OPTIONS);
      } catch {
        // Payment may have completed while the cancellation was being requested.
        try {
          link = await payOS.paymentRequests.get(payment.orderCode, PAYOS_OPTIONS);
        } catch {
          fail("Chưa thể xác nhận hủy liên kết PayOS. Vui lòng thử lại sau.", 502);
        }
      }
      validateProviderLink(payment, link);
      if (link.status === "PAID") return { paid: await confirmProviderPayment(payment, order, link) };
      if (link.amountPaid > 0 || !["CANCELLED", "EXPIRED", "FAILED"].includes(link.status)) {
        fail("Liên kết PayOS chưa được đóng. Vui lòng thử lại sau.", 409);
      }
    }

    if (link.status === "EXPIRED" || (link.status === "CANCELLED" && expired)) {
      await closePayment(payment, "expired", "Liên kết thanh toán đã hết hạn.", link);
    } else if (link.status === "CANCELLED" || link.status === "FAILED") {
      await closePayment(payment, link.status === "CANCELLED" ? "cancelled" : "failed", "Liên kết thanh toán đã kết thúc.", link);
    } else if (link.status === "PENDING") {
      const current = await Payment.findOneAndUpdate({ _id: payment._id, status: { $ne: "paid" } }, {
        $set: { status: "pending", paymentLinkId: link.id, failureReason: "" },
      }, { returnDocument: "after" });
      if (!current) return { paid: await completeRecordedPayment(await Payment.findById(payment._id), order) };
      if (mode === "checkout") reusable = current;
    } else {
      fail("Chưa xác định được trạng thái giao dịch PayOS.", 502);
    }
  }
  const concurrentlyPaid = await Payment.findOne({ order: order._id, provider: "payos", status: "paid" });
  if (concurrentlyPaid) return { paid: await completeRecordedPayment(concurrentlyPaid, order) };
  return { reusable };
};

/**
 * Tạo PayOS payment link cho Order đang pending.
 * Giá trị tiền và danh sách sản phẩm luôn lấy từ Order snapshot trong DB,
 * không nhận amount/items từ request body của client.
 */
export const createPaymentLinkForOrder = async (orderId, userId) => {
  if (!mongoose.isValidObjectId(orderId)) fail("Mã đơn hàng không hợp lệ.");

  return withPaymentOperation({ _id: orderId, user: userId }, async (order, renew) => {
    if (order.status === "paid") {
      await completeEnrollment(order);
      return { orderId: order._id, status: "paid" };
    }
    if (order.status !== "pending") fail("Chỉ có thể thanh toán đơn hàng đang chờ thanh toán.", 409);

    const existing = await reconcilePayments(order, "checkout", renew);
    if (existing.paid) return toPublicPayment(existing.paid);
    const existingEnrollment = await Enrollment.exists({
      student: order.user, course: { $in: order.items.map((item) => item.course) },
    });
    if (existingEnrollment) {
      if (existing.reusable || existing.unconfirmed) {
        const result = await reconcilePayments(order, "cancel", renew);
        if (result.paid) return toPublicPayment(result.paid);
      }
      fail("Bạn đã có đăng ký học cho một hoặc nhiều khóa trong đơn hàng. Vui lòng kiểm tra lại trước khi thanh toán.", 409);
    }
    if (existing.reusable) return toPublicPayment(existing.reusable);
    const currentOrder = await Order.findById(order._id).lean();
    if (currentOrder?.status === "paid") {
      await completeEnrollment(currentOrder);
      return { orderId: order._id, status: "paid" };
    }
    if (currentOrder?.status !== "pending") fail("Đơn hàng không còn chờ thanh toán.", 409);
    return createCheckout(order, existing.unconfirmed, renew);
  });
};

const createCheckout = async (order, unconfirmed, renew) => {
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

  const payOS = getPayOSClient();
  const { returnUrl: baseReturnUrl, cancelUrl: baseCancelUrl } = getPayOSRedirectUrls();
  await renew();
  const payment = unconfirmed || await createPendingPayment({ order, userId: order.user });
  const expiredAt = Math.floor((Date.now() + LINK_TTL_MS) / 1000);
  const prepared = await Payment.updateOne({ _id: payment._id, status: { $ne: "paid" } }, {
    $set: { status: "pending", expiresAt: new Date(expiredAt * 1000), providerResolvedAt: null },
  });
  if (!prepared.matchedCount) {
    return toPublicPayment(await completeRecordedPayment(await Payment.findById(payment._id), order));
  }
  const current = await Order.findById(order._id).lean();
  if (current.status === "paid") {
    // A new local attempt has not been sent to PayOS yet.
    if (!unconfirmed) await closePayment(payment, "cancelled", "Đơn hàng đã được thanh toán.");
    await completeEnrollment(current);
    return { orderId: order._id, status: "paid" };
  }

  try {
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
      expiredAt,
    }, PAYOS_OPTIONS);

    if (!paymentLink?.checkoutUrl || !paymentLink?.paymentLinkId ||
        Number(paymentLink.orderCode) !== payment.orderCode || Number(paymentLink.amount) !== amount ||
        paymentLink.status !== "PENDING") {
      throw new Error("PayOS không trả về liên kết thanh toán hợp lệ.");
    }

    const saved = await Payment.findOneAndUpdate({ _id: payment._id, status: "pending" }, {
      $set: {
        paymentLinkId: String(paymentLink.paymentLinkId), checkoutUrl: String(paymentLink.checkoutUrl),
        rawResponse: paymentLink, failureReason: "",
      },
    }, { returnDocument: "after" });
    const latestOrder = await Order.findById(order._id).lean();
    if (latestOrder?.status === "paid") {
      await completeEnrollment(latestOrder);
      return { orderId: order._id, status: "paid" };
    }
    if (!saved) fail("Trạng thái thanh toán đã thay đổi. Vui lòng kiểm tra lại đơn hàng.", 409);
    return toPublicPayment(saved);
  } catch (error) {
    // The provider may have created the link even when the response was lost.
    await Payment.updateOne({ _id: payment._id, status: "pending" }, {
      $set: { failureReason: "Chưa nhận được xác nhận tạo liên kết PayOS. Vui lòng thử lại." },
    }).catch((saveError) => {
      console.error("Không thể cập nhật trạng thái Payment sau lỗi PayOS:", saveError.message);
    });

    console.error("PayOS create payment link error:", error?.message || error);
    fail("Không thể tạo liên kết thanh toán. Vui lòng thử lại.", 502);
  }
};

export const cancelPendingOrder = async (orderId, userId, isAdmin = false) => {
  if (!mongoose.isValidObjectId(orderId)) fail("Mã đơn hàng không hợp lệ.");
  const existing = await Order.findById(orderId).select("user status").lean();
  if (!existing) fail("Không tìm thấy đơn hàng.", 404);
  if (!isAdmin && String(existing.user) !== String(userId)) fail("Bạn không có quyền hủy đơn hàng này.", 403);
  return withPaymentOperation({ _id: orderId }, async (order, renew) => {
    if (order.status !== "pending") fail("Chỉ có thể hủy đơn hàng đang chờ thanh toán.", 409);
    const result = await reconcilePayments(order, "cancel", renew);
    if (result.paid) fail("Đơn hàng đã được thanh toán và không thể hủy.", 409);
    await renew();
    const cancelled = await Order.findOneAndUpdate({ _id: orderId, status: "pending" }, {
      $set: { status: "cancelled", cancelledAt: new Date() },
    }, { returnDocument: "after", runValidators: true });
    if (!cancelled) fail("Trạng thái đơn hàng đã thay đổi. Vui lòng tải lại.", 409);
    return cancelled;
  });
};


/**
 * Trả trạng thái Order và lần Payment gần nhất cho chủ đơn hàng.
 * Dùng cho trang kết quả thanh toán; đối chiếu PayOS nếu webhook chưa tới.
 */
export const getPaymentStatusForOrder = async (orderId, userId) => {
  if (!mongoose.isValidObjectId(orderId)) fail("Mã đơn hàng không hợp lệ.");

  const filter = { _id: orderId, user: userId };
  await withPaymentOperation(filter, async (order, renew) => {
    if (order.status === "pending") await reconcilePayments(order, "status", renew);
  }, true);

  const order = await Order.findOne(filter)
    .lean();
  if (!order) fail("Không tìm thấy đơn hàng.", 404);
  if (order.status === "paid") await completeEnrollment(order);

  const payment = await Payment.findOne({ order: order._id, provider: "payos", ...(order.status === "paid" ? { status: "paid" } : {}) })
    .sort({ createdAt: -1 })
    .select("_id orderCode paymentLinkId amount currency status paidAt failureReason createdAt expiresAt")
    .lean();

  const { _id, status, totalAmount, currency, paidAt, cancelledAt, createdAt } = order;
  return { order: { _id, status, totalAmount, currency, paidAt, cancelledAt, createdAt }, payment };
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
  if (payment.paymentLinkId && paymentLinkId && payment.paymentLinkId !== paymentLinkId) {
    fail("paymentLinkId webhook không khớp với Payment.", 409);
  }

  const order = await Order.findById(payment.order);
  if (!order) fail("Không tìm thấy Order của Payment.", 404);
  if (Number(order.totalAmount) !== Number(payment.amount) || (order.currency || "VND") !== "VND") {
    fail("Thông tin số tiền hoặc đơn vị tiền tệ không khớp với Order.", 409);
  }

  // Individual bank transfers can be smaller than the order total. Only a signed
  // provider response confirming the full order amount can complete such a payment.
  if (amount !== Number(payment.amount)) {
    const link = await getPayOSClient().paymentRequests.get(payment.orderCode, PAYOS_OPTIONS);
    validateProviderLink(payment, link);
    if (link.status !== "PAID") return { processed: false, reason: "payment_not_fully_paid" };
    const confirmed = await confirmProviderPayment(payment, order, link);
    return { processed: true, duplicate: payment.status === "paid", paymentId: confirmed._id,
      orderId: order._id, enrollmentCount: order.items.length };
  }

  const result = await settlePayment(payment, order, reference, webhookData, paymentLinkId);

  return {
    processed: true,
    duplicate: result.duplicate,
    paymentId: payment._id,
    orderId: order._id,
    enrollmentCount: order.items.length,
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
  "status", "paidAt", "failureReason", "createdAt", "updatedAt", "expiresAt",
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

  if (["pending", "paid", "failed", "cancelled", "expired"].includes(query.status)) {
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
