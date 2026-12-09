import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { getErrorMessage } from "../api/client";
import { paymentApi } from "../api/services";
import { formatPrice } from "../utils/constants";
import Alert from "../components/Alert";
import "./PaymentResultPage.css";

const MAX_ATTEMPTS = 20;
const POLL_INTERVAL_MS = 2000;

export default function PaymentResultPage() {
  const [searchParams] = useSearchParams();
  const orderId = searchParams.get("orderId") || "";
  const redirectResult = searchParams.get("paymentResult");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [attempts, setAttempts] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!orderId) {
      setError("Không tìm thấy mã đơn hàng trong đường dẫn trả về.");
      setLoading(false);
      return undefined;
    }

    let active = true;
    let timeoutId;
    let attempt = 0;

    const checkStatus = async () => {
      try {
        const response = await paymentApi.getStatus(orderId);
        if (!active) return;
        setResult(response.data);
        setError("");
        setAttempts(attempt);

        // Chỉ trạng thái Order do backend trả về mới được xem là thành công.
        if (response.data?.order?.status === "paid") {
          setLoading(false);
          return;
        }
        if (response.data?.order?.status === "cancelled") {
          setLoading(false);
          return;
        }
      } catch (err) {
        if (!active) return;
        setError(getErrorMessage(err, "Không thể kiểm tra trạng thái thanh toán."));
        setLoading(false);
        return;
      }

      attempt += 1;
      setAttempts(attempt);
      if (attempt >= MAX_ATTEMPTS) {
        setLoading(false);
        return;
      }
      timeoutId = window.setTimeout(checkStatus, POLL_INTERVAL_MS);
    };

    checkStatus();
    return () => {
      active = false;
      window.clearTimeout(timeoutId);
    };
  }, [orderId]);

  const order = result?.order;
  const payment = result?.payment;
  const orderStatus = order?.status;
  const isPaid = orderStatus === "paid";
  const isOrderCancelled = orderStatus === "cancelled";
  const isRedirectCancelled = redirectResult === "cancel" && !isPaid;
  const isPaymentFailed = payment?.status === "failed";
  const isPending = !isPaid && !isOrderCancelled && !isPaymentFailed;

  return (
    <main className="payment-result-page">
      <section className={`payment-result-card ${isPaid ? "is-success" : isPaymentFailed || isOrderCancelled ? "is-error" : "is-pending"}`}>
        <div className="payment-result-icon" aria-hidden="true">{isPaid ? "✓" : isPaymentFailed || isOrderCancelled ? "!" : "…"}</div>
        <span className="payment-result-eyebrow">ORBITLEARN / PAYMENT</span>
        <h1>{isPaid ? "Thanh toán thành công" : isPaymentFailed ? "Thanh toán thất bại" : isOrderCancelled ? "Đơn hàng đã được hủy" : isRedirectCancelled ? "Bạn đã hủy thao tác thanh toán" : "Đang xác nhận thanh toán"}</h1>
        <p className="payment-result-description">
          {isPaid
            ? "PayOS đã được xác minh và OrbitLearn đã ghi nhận đơn hàng thanh toán thành công."
            : isPaymentFailed
              ? payment?.failureReason || "Giao dịch chưa thành công. Bạn có thể quay lại đơn hàng để thử lại nếu đơn vẫn đang chờ thanh toán."
              : isOrderCancelled
                ? "Đơn hàng này đã bị hủy và không thể tiếp tục thanh toán."
                : isRedirectCancelled
                  ? "PayOS đã chuyển bạn về OrbitLearn. Việc quay lại không tự động hủy đơn hàng; trạng thái thực tế được lấy từ backend."
                  : "Hệ thống đang kiểm tra trạng thái đơn hàng từ máy chủ. Không đóng trang trong khi quá trình xác nhận đang diễn ra."}
        </p>

        {error && <Alert>{error}</Alert>}
        {!error && loading && <p className="payment-result-polling">Đang kiểm tra lần {attempts + 1}/{MAX_ATTEMPTS}…</p>}
        {!loading && isPending && !error && <p className="payment-result-polling">Chưa nhận được xác nhận thanh toán từ PayOS. Bạn có thể kiểm tra lại hoặc quay về đơn hàng.</p>}

        {order && <div className="payment-result-meta">
          <div><span>Mã đơn hàng</span><strong>#{String(order._id).slice(-8).toUpperCase()}</strong></div>
          <div><span>Tổng tiền</span><strong>{formatPrice(order.totalAmount)}</strong></div>
          <div><span>Trạng thái đơn hàng</span><strong>{orderStatus || "Chưa xác định"}</strong></div>
          {payment?.orderCode && <div><span>Mã thanh toán PayOS</span><strong>{payment.orderCode}</strong></div>}
        </div>}

        <div className="payment-result-actions">
          {isPaid && <Link className="btn btn-primary" to="/my-learning">Vào khóa học của tôi</Link>}
          {orderId && <Link className={isPaid ? "btn" : "btn btn-primary"} to={`/orders/${orderId}`}>Xem chi tiết đơn hàng</Link>}
          <Link className="btn" to="/orders">Lịch sử đơn hàng</Link>
        </div>
      </section>
    </main>
  );
}
