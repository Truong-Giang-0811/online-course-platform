import { useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { getErrorMessage } from "../api/client";
import { paymentApi } from "../api/services";
import { formatPrice } from "../utils/constants";
import Alert from "../components/Alert";
import "./PaymentResultPage.css";

const MAX_ATTEMPTS = 20;
const POLL_INTERVAL_MS = 3000;

export default function PaymentResultPage() {
  const [searchParams] = useSearchParams();
  const { pathname } = useLocation();
  const orderId = searchParams.get("orderId") || "";
  const redirectResult = searchParams.get("paymentResult") || (pathname === "/payment/cancel" ? "cancel" : "return");
  const [refresh, setRefresh] = useState(0);

  if (!orderId) {
    return <main className="payment-result-page"><section className="payment-result-card"><Alert>Không tìm thấy mã đơn hàng.</Alert><Link className="btn" to="/orders">Xem đơn hàng</Link></section></main>;
  }

  return <PaymentResult key={`${orderId}:${refresh}`} orderId={orderId} redirectResult={redirectResult} onRefresh={() => setRefresh((value) => value + 1)} />;
}

function PaymentResult({ orderId, redirectResult, onRefresh }) {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [attempts, setAttempts] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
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
        if (response.data?.order?.status === "cancelled" ||
            ["failed", "cancelled", "expired"].includes(response.data?.payment?.status) || redirectResult === "cancel") {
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
  }, [orderId, redirectResult]);

  const order = result?.order;
  const payment = result?.payment;
  const orderStatus = order?.status;
  const isPaid = orderStatus === "paid";
  const isOrderCancelled = orderStatus === "cancelled";
  const isRedirectCancelled = redirectResult === "cancel" && !isPaid;
  const isPaymentFailed = ["failed", "cancelled", "expired"].includes(payment?.status) && !isPaid && !isOrderCancelled;
  const isPending = !isPaid && !isOrderCancelled && !isPaymentFailed;

  return (
    <main className="payment-result-page">
      <section className={`payment-result-card ${isPaid ? "is-success" : isPaymentFailed || isOrderCancelled ? "is-error" : "is-pending"}`}>
        <div className="payment-result-icon" aria-hidden="true">{isPaid ? "✓" : isPaymentFailed || isOrderCancelled ? "!" : "…"}</div>
        <span className="payment-result-eyebrow">CGNdemy / Thanh toán</span>
        <h1>{isPaid ? "Thanh toán thành công" : isOrderCancelled ? "Đơn hàng đã được hủy" : payment?.status === "expired" ? "Liên kết thanh toán đã hết hạn" : payment?.status === "cancelled" ? "Giao dịch đã được hủy" : isPaymentFailed ? "Thanh toán thất bại" : isRedirectCancelled ? "Bạn đã hủy thao tác thanh toán" : loading ? "Đang xác nhận thanh toán" : "Chưa xác nhận thanh toán"}</h1>
        <p className="payment-result-description">
          {isPaid
            ? "Thanh toán đã được xác nhận. Bạn có thể truy cập các khóa học đã mua."
            : isPaymentFailed
              ? payment?.failureReason || "Giao dịch chưa thành công. Bạn có thể quay lại đơn hàng để thử lại nếu đơn vẫn đang chờ thanh toán."
              : isOrderCancelled
                ? "Đơn hàng này đã bị hủy và không thể tiếp tục thanh toán."
                : isRedirectCancelled
                  ? "Đơn hàng vẫn đang chờ thanh toán. Bạn có thể quay lại đơn hàng để tiếp tục."
                  : "Trạng thái thanh toán được kiểm tra từ máy chủ."}
        </p>

        {error && <Alert>{error}</Alert>}
        {!error && loading && <p className="payment-result-polling">Đang kiểm tra lần {attempts + 1}/{MAX_ATTEMPTS}…</p>}
        {!loading && isPending && !error && <p className="payment-result-polling">Chưa nhận được xác nhận thanh toán từ PayOS. Bạn có thể kiểm tra lại hoặc quay về đơn hàng.</p>}

        {order && <div className="payment-result-meta">
          <div><span>Mã đơn hàng</span><strong>#{String(order._id).slice(-8).toUpperCase()}</strong></div>
          <div><span>Tổng tiền</span><strong>{formatPrice(order.totalAmount)}</strong></div>
          <div><span>Trạng thái đơn hàng</span><strong>{{ paid: "Đã thanh toán", pending: "Chờ thanh toán", cancelled: "Đã hủy" }[orderStatus] || "Chưa xác định"}</strong></div>
          {payment?.orderCode && <div><span>Mã thanh toán PayOS</span><strong>{payment.orderCode}</strong></div>}
        </div>}

        <div className="payment-result-actions">
          {isPaid && <Link className="btn btn-primary" to="/my-learning">Vào khóa học của tôi</Link>}
          {orderId && <Link className={isPaid || isOrderCancelled ? "btn" : "btn btn-primary"} to={`/orders/${orderId}`}>{orderStatus === "pending" ? "Quay lại thanh toán" : "Xem chi tiết đơn hàng"}</Link>}
          {!loading && !isPaid && !isOrderCancelled && <button type="button" className="btn" onClick={onRefresh}>Kiểm tra lại trạng thái</button>}
          <Link className="btn" to="/payments">Lịch sử thanh toán</Link>
          <Link className="btn" to="/orders">Lịch sử đơn hàng</Link>
        </div>
      </section>
    </main>
  );
}
