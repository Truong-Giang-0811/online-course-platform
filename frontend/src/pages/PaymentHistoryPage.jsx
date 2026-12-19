import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { getErrorMessage } from "../api/client";
import { paymentApi } from "../api/services";
import Alert from "../components/Alert";
import Pagination from "../components/Pagination";
import { formatPrice } from "../utils/constants";
import "./PaymentHistoryPage.css";

const PAYMENT_STATUS = {
  pending: ["Đang chờ", "pending"],
  paid: ["Thành công", "paid"],
  failed: ["Thất bại", "failed"],
  cancelled: ["Đã hủy", "cancelled"],
  expired: ["Hết hạn", "cancelled"],
};
const dateTime = (value) => value ? new Date(value).toLocaleString("vi-VN") : "—";
const shortCode = (value) => value ? String(value) : "—";

function PaymentStatus({ status }) {
  const [label, className] = PAYMENT_STATUS[status] || [status || "Không rõ", "pending"];
  return <span className={`payment-history-status ${className}`}>{label}</span>;
}

export default function PaymentHistoryPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [payments, setPayments] = useState([]);
  const [payment, setPayment] = useState(null);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadList = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await paymentApi.mine({
        page,
        limit: 10,
        ...(status ? { status } : {}),
        ...(search ? { search } : {}),
      });
      setPayments(result.data || []);
      setPagination(result.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      setError(getErrorMessage(err, "Không thể tải lịch sử thanh toán."));
    } finally {
      setLoading(false);
    }
  }, [page, status, search]);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await paymentApi.getMine(id);
      setPayment(result.data);
    } catch (err) {
      setError(getErrorMessage(err, "Không thể tải chi tiết giao dịch."));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (id) loadDetail();
    else loadList();
  }, [id, loadDetail, loadList]);

  const submitSearch = (event) => {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  };

  if (id) {
    return (
      <div className="payment-history-page">
        <div className="payment-history-heading">
          <div><span className="shopping-eyebrow">ORBITLEARN / PAYMENTS</span><h1>Chi tiết giao dịch</h1><p>Thông tin giao dịch thanh toán của bạn.</p></div>
          <Link className="btn" to="/payments">← Lịch sử thanh toán</Link>
        </div>
        <Alert>{error}</Alert>
        {loading ? <div className="shopping-loading">Đang tải giao dịch...</div> : payment && (
          <section className="payment-detail-card">
            <div className="payment-detail-top">
              <div><small>MÃ GIAO DỊCH NỘI BỘ</small><h2>#{String(payment._id).toUpperCase()}</h2><span>Khởi tạo lúc {dateTime(payment.createdAt)}</span></div>
              <PaymentStatus status={payment.status} />
            </div>
            <div className="payment-detail-grid">
              <div><span>Mã đơn PayOS</span><strong>{shortCode(payment.orderCode)}</strong></div>
              <div><span>Mã tham chiếu giao dịch</span><strong>{payment.transactionReference || payment.providerTransactionId || "Chưa có"}</strong></div>
              <div><span>Phương thức</span><strong>{String(payment.provider || "payos").toUpperCase()}</strong></div>
              <div><span>Thời gian thanh toán</span><strong>{dateTime(payment.paidAt)}</strong></div>
              <div><span>Số tiền</span><strong className="payment-detail-amount">{formatPrice(payment.amount)}</strong></div>
              <div><span>Đơn vị tiền tệ</span><strong>{payment.currency || "VND"}</strong></div>
            </div>
            {["failed", "cancelled", "expired"].includes(payment.status) && payment.failureReason && <div className="payment-failure-note">{payment.failureReason}</div>}
            {payment.order && (
              <div className="payment-order-summary">
                <div className="payment-order-summary-heading"><strong>Đơn hàng liên quan</strong><Link to={`/orders/${payment.order._id}`}>Xem đơn hàng →</Link></div>
                <div className="payment-order-summary-meta"><span>#{String(payment.order._id).slice(-8).toUpperCase()}</span><PaymentStatus status={payment.order.status} /><strong>{formatPrice(payment.order.totalAmount)}</strong></div>
                <ul>{(payment.order.items || []).map((item, index) => <li key={`${item.courseTitle}-${index}`}><span>{item.courseTitle}</span><strong>{formatPrice(item.price)}</strong></li>)}</ul>
              </div>
            )}
            <div className="payment-detail-actions"><Link className="btn btn-primary" to="/orders">Xem đơn hàng của tôi</Link></div>
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="payment-history-page">
      <div className="payment-history-heading">
        <div><span className="shopping-eyebrow">ORBITLEARN / PAYMENTS</span><h1>Lịch sử thanh toán</h1><p>Theo dõi các giao dịch PayOS và trạng thái thanh toán của bạn.</p></div>
        <Link className="btn" to="/orders">Đơn hàng của tôi</Link>
      </div>
      <div className="payment-history-toolbar">
        <span><strong>{pagination.total || 0}</strong> giao dịch</span>
        <div className="payment-history-filters">
          <form onSubmit={submitSearch}>
            <input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Mã đơn PayOS / mã giao dịch..." aria-label="Tìm giao dịch" />
            <button className="btn btn-primary" type="submit">Tìm kiếm</button>
          </form>
          <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} aria-label="Lọc trạng thái">
            <option value="">Tất cả trạng thái</option>
            <option value="pending">Đang chờ</option>
            <option value="paid">Thành công</option>
            <option value="failed">Thất bại</option>
            <option value="cancelled">Đã hủy</option>
            <option value="expired">Hết hạn</option>
          </select>
        </div>
      </div>
      <Alert>{error}</Alert>
      {loading ? <div className="shopping-loading">Đang tải lịch sử thanh toán...</div> : payments.length ? <>
        <div className="payment-history-table-wrap">
          <table className="payment-history-table">
            <thead><tr><th>Mã giao dịch</th><th>Ngày tạo</th><th>Mã đơn PayOS</th><th>Đơn hàng</th><th>Số tiền</th><th>Trạng thái</th><th /></tr></thead>
            <tbody>{payments.map((item) => (
              <tr key={item._id}>
                <td><strong>#{String(item._id).slice(-8).toUpperCase()}</strong><small>{item.transactionReference || item.providerTransactionId || "Chưa có mã tham chiếu"}</small></td>
                <td>{dateTime(item.createdAt)}</td>
                <td>{item.orderCode || "—"}</td>
                <td>{item.order?._id ? `#${String(item.order._id).slice(-8).toUpperCase()}` : "—"}</td>
                <td><strong>{formatPrice(item.amount)}</strong></td>
                <td><PaymentStatus status={item.status} /></td>
                <td><Link className="payment-history-view" to={`/payments/${item._id}`}>Chi tiết →</Link></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <Pagination pagination={pagination} onChange={setPage} />
      </> : (
        <div className="shopping-empty">
          <span>₫</span><h2>Chưa có giao dịch thanh toán</h2>
          <p>Các giao dịch được tạo khi bạn thanh toán đơn hàng sẽ xuất hiện tại đây.</p>
          <button className="btn btn-primary" onClick={() => navigate("/orders")}>Xem đơn hàng</button>
        </div>
      )}
    </div>
  );
}
