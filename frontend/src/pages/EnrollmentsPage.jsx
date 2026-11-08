import { useCallback, useEffect, useState } from "react";
import { getErrorMessage } from "../api/client";
import { enrollmentApi } from "../api/services";
import Alert from "../components/Alert";
import Pagination from "../components/Pagination";
import "./AdminWorkspace.css";
import "./EnrollmentsPage.css";

const STATUS = { active: "Đang học", revoked: "Đã thu hồi", refunded: "Đã hoàn tiền" };

export default function EnrollmentsPage() {
  const [items, setItems] = useState([]);
  const [stats, setStats] = useState({ total: 0, active: 0, revoked: 0, refunded: 0 });
  const [pagination, setPagination] = useState(null);
  const [keyword, setKeyword] = useState("");
  const [appliedKeyword, setAppliedKeyword] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selectedEnrollment, setSelectedEnrollment] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const params = { page, limit: 10, ...(appliedKeyword.trim() ? { keyword: appliedKeyword.trim() } : {}), ...(status !== "all" ? { status } : {}) };
      const [listResult, statsResult] = await Promise.all([enrollmentApi.list(params), enrollmentApi.stats()]);
      setItems(listResult.data || []); setPagination(listResult.pagination || null); setStats(statsResult.data || { total: 0, active: 0, revoked: 0, refunded: 0 });
    } catch (err) { setError(getErrorMessage(err, "Không thể tải danh sách đăng ký.")); }
    finally { setLoading(false); }
  }, [page, appliedKeyword, status]);

  useEffect(() => { load(); }, [load]);

  const updateStatus = async (item, nextStatus) => {
    setBusyId(item._id); setError(""); setNotice("");
    try {
      const result = await enrollmentApi.setStatus(item._id, nextStatus);
      setNotice(result.message || "Đã cập nhật quyền học.");
      await load();
    } catch (err) { setError(getErrorMessage(err)); }
    finally { setBusyId(""); }
  };

  const submitSearch = (event) => { event.preventDefault(); setPage(1); setAppliedKeyword(keyword); };
  const viewDetail = async (id) => {
    try {
      const result = await enrollmentApi.get(id);
      setSelectedEnrollment(result.data || null);
    } catch (err) { setError(getErrorMessage(err)); }
  };

  return (
    <div className="admin-workspace admin-enrollments-page">
      <header className="admin-page-heading"><div><span className="admin-eyebrow">LEARNING OPERATIONS</span><h1>Quản lý đăng ký khóa học</h1><p>Theo dõi học viên, khóa học và trạng thái quyền truy cập.</p></div><div className="admin-heading-mark">▣</div></header>
      <Alert type="success">{notice}</Alert><Alert>{error}</Alert>
      <div className="enrollment-stat-grid">
        <div><span>Tổng lượt đăng ký</span><strong>{stats.total}</strong></div><div><span>Đang hoạt động</span><strong>{stats.active}</strong></div><div><span>Đã thu hồi</span><strong>{stats.revoked}</strong></div><div><span>Đã hoàn tiền</span><strong>{stats.refunded}</strong></div>
      </div>
      <section className="admin-list-section">
        <div className="admin-list-heading"><div><h2>Danh sách Enrollment</h2><p>Tìm theo học viên, email hoặc tên khóa học.</p></div></div>
        <form className="admin-filter-bar" onSubmit={submitSearch}><input value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="Tìm học viên, email, khóa học..."/><select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="all">Tất cả trạng thái</option><option value="active">Đang học</option><option value="revoked">Đã thu hồi</option><option value="refunded">Đã hoàn tiền</option></select><button className="btn btn-primary" type="submit">Tìm kiếm</button></form>
        <div className="admin-table-wrap"><table className="table"><thead><tr><th>HỌC VIÊN</th><th>KHÓA HỌC</th><th>NGÀY ĐĂNG KÝ</th><th>TRẠNG THÁI</th><th>THAO TÁC</th></tr></thead><tbody>
          {loading ? <tr><td colSpan="5">Đang tải dữ liệu...</td></tr> : items.length === 0 ? <tr><td colSpan="5">Chưa có lượt đăng ký phù hợp.</td></tr> : items.map((item) => <tr key={item._id}>
            <td><strong>{item.student?.fullName || "—"}</strong><br/><small>{item.student?.email || ""}</small></td><td>{item.course?.title || "Khóa học không tồn tại"}</td><td>{new Date(item.enrolledAt).toLocaleDateString("vi-VN")}</td><td><span className={`enrollment-admin-status status-${item.status}`}>{STATUS[item.status] || item.status}</span></td><td><div className="actions"><button className="btn btn-sm" onClick={() => viewDetail(item._id)}>Chi tiết</button>{item.status === "active" ? <button className="btn btn-sm btn-danger" disabled={busyId === item._id} onClick={() => updateStatus(item, "revoked")}>Thu hồi quyền</button> : item.status === "revoked" ? <button className="btn btn-sm btn-primary" disabled={busyId === item._id} onClick={() => updateStatus(item, "active")}>Kích hoạt lại</button> : <span className="muted small">Đã hoàn tiền</span>}</div></td>
          </tr>)}
        </tbody></table></div>
        <Pagination pagination={pagination} onChange={setPage}/>
      </section>
      {selectedEnrollment && <div className="enrollment-detail-backdrop" role="presentation" onClick={() => setSelectedEnrollment(null)}><section className="enrollment-detail-panel" role="dialog" aria-modal="true" aria-label="Chi tiết đăng ký" onClick={(event) => event.stopPropagation()}><button className="enrollment-detail-close" onClick={() => setSelectedEnrollment(null)} aria-label="Đóng">×</button><span className="admin-eyebrow">ENROLLMENT DETAIL</span><h2>Chi tiết đăng ký</h2><dl><dt>Học viên</dt><dd>{selectedEnrollment.student?.fullName} · {selectedEnrollment.student?.email}</dd><dt>Khóa học</dt><dd>{selectedEnrollment.course?.title}</dd><dt>Trạng thái</dt><dd>{STATUS[selectedEnrollment.status] || selectedEnrollment.status}</dd><dt>Ngày đăng ký</dt><dd>{new Date(selectedEnrollment.enrolledAt).toLocaleString("vi-VN")}</dd><dt>Order liên kết</dt><dd>{selectedEnrollment.order || "Không có (đăng ký miễn phí)"}</dd><dt>Enrollment ID</dt><dd>{selectedEnrollment._id}</dd></dl></section></div>}
    </div>
  );
}
