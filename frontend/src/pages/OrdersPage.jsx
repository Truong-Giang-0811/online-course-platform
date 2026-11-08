import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { getErrorMessage } from "../api/client";
import { orderApi } from "../api/services";
import Alert from "../components/Alert";
import Pagination from "../components/Pagination";
import { formatPrice } from "../utils/constants";
import "./OrderPages.css";

const STATUS = {
  pending: ["Chờ thanh toán", "pending"],
  paid: ["Đã thanh toán", "paid"],
  cancelled: ["Đã hủy", "cancelled"],
  refunded: ["Đã hoàn tiền", "refunded"],
};
const dateTime = (value) => value ? new Date(value).toLocaleString("vi-VN") : "—";

export default function OrdersPage() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [order, setOrder] = useState(null);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(location.state?.created ? "Đơn hàng đã được tạo. Bạn có thể thanh toán khi Phase 11 được tích hợp." : "");

  const loadList = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const result = await orderApi.mine({ page, limit: 10, ...(status ? { status } : {}) });
      setOrders(result.data || []); setPagination(result.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) { setError(getErrorMessage(err, "Không thể tải lịch sử đơn hàng.")); }
    finally { setLoading(false); }
  }, [page, status]);

  const loadDetail = useCallback(async () => {
    setLoading(true); setError("");
    try { const result = await orderApi.getMine(id); setOrder(result.data); }
    catch (err) { setError(getErrorMessage(err, "Không thể tải chi tiết đơn hàng.")); }
    finally { setLoading(false); }
  }, [id]);

  useEffect(() => { if (id) loadDetail(); else loadList(); }, [id, loadDetail, loadList]);

  const cancel = async () => {
    if (!order || !window.confirm("Bạn chắc chắn muốn hủy đơn hàng này?")) return;
    setBusy(true); setError("");
    try { const result = await orderApi.cancelMine(order._id); setOrder(result.data); setNotice("Đã hủy đơn hàng."); }
    catch (err) { setError(getErrorMessage(err, "Không thể hủy đơn hàng.")); }
    finally { setBusy(false); }
  };

  if (id) return (
    <div className="orders-page">
      <div className="orders-heading"><div><span className="shopping-eyebrow">ORBITLEARN / ORDERS</span><h1>Chi tiết đơn hàng</h1><p>Thông tin và trạng thái xử lý đơn hàng.</p></div><Link className="btn" to="/orders">← Lịch sử đơn hàng</Link></div>
      <Alert type="success">{notice}</Alert><Alert>{error}</Alert>
      {loading ? <div className="shopping-loading">Đang tải đơn hàng...</div> : order && <>
        <section className="order-detail-card">
          <div className="order-detail-top"><div><small>MÃ ĐƠN HÀNG</small><h2>#{order._id}</h2><span>Đặt lúc {dateTime(order.createdAt)}</span></div><span className={`order-status ${STATUS[order.status]?.[1]}`}>{STATUS[order.status]?.[0] || order.status}</span></div>
          <div className="order-course-list">{order.items?.map((item, index) => <article className="order-course" key={`${item.course?._id || item.course}-${index}`}>
            <div className="order-course-thumb">{item.course?.coverImageUrl ? <img src={item.course.coverImageUrl} alt="" /> : "O"}</div>
            <div className="order-course-name"><strong>{item.courseTitle}</strong><small>{item.course?.slug ? "Khóa học OrbitLearn" : "Thông tin khóa học tại thời điểm đặt"}</small></div>
            <strong>{formatPrice(item.price)}</strong>
          </article>)}</div>
          <div className="order-total"><span>Tổng cộng</span><strong>{formatPrice(order.totalAmount)}</strong></div>
          <div className="order-detail-note">{order.status === "pending" ? "Đơn hàng đang chờ thanh toán. Phương thức thanh toán trực tuyến sẽ được bổ sung ở Phase 11." : order.status === "paid" ? "Thanh toán đã được xác nhận. Quyền truy cập khóa học được cấp theo trạng thái đăng ký." : order.status === "refunded" ? "Đơn hàng đã được hoàn tiền." : "Đơn hàng này đã bị hủy."}</div>
          {order.status === "pending" && <button className="btn btn-danger" disabled={busy} onClick={cancel}>{busy ? "Đang xử lý..." : "Hủy đơn hàng"}</button>}
        </section>
      </>}
    </div>
  );

  return (
    <div className="orders-page">
      <div className="orders-heading"><div><span className="shopping-eyebrow">ORBITLEARN / ORDERS</span><h1>Đơn hàng của tôi</h1><p>Theo dõi các đơn hàng và trạng thái thanh toán.</p></div><Link className="btn" to="/courses">Khám phá khóa học</Link></div>
      <Alert type="success">{notice}</Alert><Alert>{error}</Alert>
      <div className="orders-toolbar"><span>{pagination.total || 0} đơn hàng</span><select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">Tất cả trạng thái</option><option value="pending">Chờ thanh toán</option><option value="paid">Đã thanh toán</option><option value="cancelled">Đã hủy</option><option value="refunded">Đã hoàn tiền</option></select></div>
      {loading ? <div className="shopping-loading">Đang tải lịch sử...</div> : orders.length ? <>
        <div className="orders-table-wrap"><table className="orders-table"><thead><tr><th>Mã đơn</th><th>Ngày tạo</th><th>Khóa học</th><th>Tổng tiền</th><th>Trạng thái</th><th></th></tr></thead><tbody>{orders.map((item) => <tr key={item._id}><td><strong>#{item._id.slice(-8).toUpperCase()}</strong></td><td>{dateTime(item.createdAt)}</td><td>{item.items?.length || 0} khóa học</td><td><strong>{formatPrice(item.totalAmount)}</strong></td><td><span className={`order-status ${STATUS[item.status]?.[1]}`}>{STATUS[item.status]?.[0] || item.status}</span></td><td><Link className="order-view-link" to={`/orders/${item._id}`}>Chi tiết →</Link></td></tr>)}</tbody></table></div>
        <Pagination pagination={pagination} onChange={setPage} />
      </> : <div className="shopping-empty"><span>▤</span><h2>Chưa có đơn hàng</h2><p>Các đơn hàng được tạo từ giỏ hàng sẽ xuất hiện tại đây.</p><button className="btn btn-primary" onClick={() => navigate("/cart")}>Mở giỏ hàng</button></div>}
    </div>
  );
}
