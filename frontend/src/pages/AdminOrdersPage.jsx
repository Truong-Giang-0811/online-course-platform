import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getErrorMessage } from "../api/client";
import { orderApi } from "../api/services";
import Alert from "../components/Alert";
import Pagination from "../components/Pagination";
import { formatPrice } from "../utils/constants";
import "./OrderPages.css";

const labels = { pending: "Chờ thanh toán", paid: "Đã thanh toán", cancelled: "Đã hủy", refunded: "Đã hoàn tiền" };
const dateTime = (value) => value ? new Date(value).toLocaleString("vi-VN") : "—";

export default function AdminOrdersPage() {
  const { id } = useParams();
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [orders, setOrders] = useState([]);
  const [stats, setStats] = useState(null);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadDetail = useCallback(async () => {
    setLoading(true); setError("");
    try { const result = await orderApi.get(id); setSelectedOrder(result.data); }
    catch (err) { setError(getErrorMessage(err, "Không thể tải chi tiết đơn hàng.")); }
    finally { setLoading(false); }
  }, [id]);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [list, summary] = await Promise.all([orderApi.list({ page, limit: 10, ...(status ? { status } : {}), ...(search ? { search } : {}) }), orderApi.stats()]);
      setOrders(list.data || []); setPagination(list.pagination || { page: 1, totalPages: 1, total: 0 }); setStats(summary.data || null);
    } catch (err) { setError(getErrorMessage(err, "Không thể tải dữ liệu đơn hàng.")); }
    finally { setLoading(false); }
  }, [page, status, search]);
  useEffect(() => { if (id) loadDetail(); else load(); }, [id, load, loadDetail]);

  const cancel = async (id) => {
    if (!window.confirm("Xác nhận hủy đơn hàng đang chờ thanh toán?")) return;
    setBusyId(id); setError(""); setNotice("");
    try { await orderApi.cancel(id); setNotice("Đã hủy đơn hàng."); await load(); }
    catch (err) { setError(getErrorMessage(err, "Không thể hủy đơn hàng.")); }
    finally { setBusyId(""); }
  };

  if (id) return <div className="orders-page">
    <div className="orders-heading"><div><span className="shopping-eyebrow">ORBITLEARN / ADMIN</span><h1>Chi tiết đơn hàng</h1><p>Thông tin đơn hàng và khách hàng.</p></div><Link className="btn" to="/manage-orders">← Danh sách đơn hàng</Link></div>
    <Alert>{error}</Alert>
    {loading ? <div className="shopping-loading">Đang tải đơn hàng...</div> : selectedOrder && <section className="order-detail-card">
      <div className="order-detail-top"><div><small>MÃ ĐƠN HÀNG</small><h2>#{selectedOrder._id}</h2><span>{selectedOrder.user?.fullName || "Người dùng"} · {selectedOrder.user?.email || "—"}</span></div><span className={`order-status ${selectedOrder.status}`}>{labels[selectedOrder.status] || selectedOrder.status}</span></div>
      <div className="order-course-list">{selectedOrder.items?.map((item, index) => <article className="order-course" key={`${item.course?._id || item.course}-${index}`}><div className="order-course-thumb">{item.course?.coverImageUrl ? <img src={item.course.coverImageUrl} alt="" /> : "O"}</div><div className="order-course-name"><strong>{item.courseTitle}</strong><small>Khóa học</small></div><strong>{formatPrice(item.price)}</strong></article>)}</div>
      <div className="order-total"><span>Tổng cộng</span><strong>{formatPrice(selectedOrder.totalAmount)}</strong></div>
      {selectedOrder.status === "pending" && <button className="btn btn-danger" disabled={busyId === selectedOrder._id} onClick={async () => { await cancel(selectedOrder._id); await loadDetail(); }}>Hủy đơn hàng</button>}
      <p className="order-admin-note">Admin không thể tự chuyển đơn sang đã thanh toán hoặc hoàn tiền. Các trạng thái này được đồng bộ bởi Payment ở Phase 11.</p>
    </section>}
  </div>;

  return <div className="orders-page">
    <div className="orders-heading"><div><span className="shopping-eyebrow">ORBITLEARN / ADMIN</span><h1>Quản lý đơn hàng</h1><p>Theo dõi đơn hàng và giám sát trạng thái xử lý.</p></div></div>
    <Alert type="success">{notice}</Alert><Alert>{error}</Alert>
    {stats && <div className="order-stat-grid"><div><small>Tổng đơn hàng</small><strong>{stats.totalOrders}</strong></div><div><small>Chờ thanh toán</small><strong>{stats.pendingOrders}</strong></div><div><small>Đã thanh toán</small><strong>{stats.paidOrders}</strong></div><div><small>Doanh thu đã thanh toán</small><strong>{formatPrice(stats.paidRevenue)}</strong></div></div>}
    <div className="orders-toolbar"><span>{pagination.total || 0} đơn hàng</span><div className="orders-filters"><form onSubmit={(e) => { e.preventDefault(); setSearch(searchInput.trim()); setPage(1); }}><input value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Tìm theo tên, email, mã đơn..." /><button className="btn" type="submit">Tìm</button></form><select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">Tất cả trạng thái</option><option value="pending">Chờ thanh toán</option><option value="paid">Đã thanh toán</option><option value="cancelled">Đã hủy</option><option value="refunded">Đã hoàn tiền</option></select></div></div>
    {loading ? <div className="shopping-loading">Đang tải đơn hàng...</div> : <div className="orders-table-wrap"><table className="orders-table"><thead><tr><th>Đơn hàng</th><th>Khách hàng</th><th>Ngày tạo</th><th>Số khóa học</th><th>Tổng tiền</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>{orders.map((order) => <tr key={order._id}><td><strong>#{order._id.slice(-8).toUpperCase()}</strong><small className="table-subtext">{order._id}</small></td><td><strong>{order.user?.fullName || "Người dùng"}</strong><small className="table-subtext">{order.user?.email || "—"}</small></td><td>{dateTime(order.createdAt)}</td><td>{order.items?.length || 0}</td><td><strong>{formatPrice(order.totalAmount)}</strong></td><td><span className={`order-status ${order.status}`}>{labels[order.status] || order.status}</span></td><td className="order-admin-actions"><Link className="order-view-link" to={`/manage-orders/${order._id}`}>Chi tiết</Link>{order.status === "pending" && <button disabled={busyId === order._id} onClick={() => cancel(order._id)}>Hủy</button>}</td></tr>)}</tbody></table>{!orders.length && <div className="shopping-empty compact"><h2>Không có đơn hàng phù hợp</h2></div>}</div>}
    {!loading && orders.length > 0 && <Pagination pagination={pagination} onChange={setPage} />}
    <p className="order-admin-note">Admin chỉ được hủy đơn đang chờ thanh toán. Trạng thái đã thanh toán và hoàn tiền được cập nhật bởi quy trình Payment ở Phase 11 để bảo đảm tính nhất quán với Enrollment.</p>
  </div>;
}
