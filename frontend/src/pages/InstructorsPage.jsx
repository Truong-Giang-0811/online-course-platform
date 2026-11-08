import { useCallback, useEffect, useState } from "react";
import { getErrorMessage } from "../api/client";
import { instructorApi } from "../api/services";
import Alert from "../components/Alert";
import Pagination from "../components/Pagination";
import "./AdminWorkspace.css";
import "./InstructorsPage.css";

const emptyForm = {
  fullName: "", email: "", avatarUrl: "", expertise: "",
  experienceYears: 0, biography: "", portfolioUrl: "",
};
const applicationLabels = { pending: "Chờ xét duyệt", approved: "Đã duyệt", rejected: "Từ chối" };
const accountLabels = { active: "Hoạt động", locked: "Đã khóa" };
const statusClass = { pending: "status-pending", approved: "status-approved", rejected: "status-rejected", active: "status-approved", locked: "status-rejected" };

const toForm = (item) => ({
  fullName: item.fullName || "",
  email: item.email || "",
  avatarUrl: item.avatarUrl || "",
  expertise: (item.profile?.expertise || []).join(", "),
  experienceYears: item.profile?.experienceYears ?? 0,
  biography: item.profile?.biography || "",
  portfolioUrl: item.profile?.portfolioUrl || "",
});

export default function InstructorsPage() {
  const [filters, setFilters] = useState({ keyword: "", applicationStatus: "", accountStatus: "", sortBy: "createdAt", sortOrder: "desc", page: 1 });
  const [keyword, setKeyword] = useState("");
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [stats, setStats] = useState({ total: 0, active: 0, locked: 0, pending: 0, approved: 0, rejected: 0 });
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [reviewNote, setReviewNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const reload = useCallback(() => setReloadKey((value) => value + 1), []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    Promise.all([
      instructorApi.list({ ...filters, limit: 10 }),
      instructorApi.stats(),
    ]).then(([listResult, statsResult]) => {
      if (cancelled) return;
      setItems(listResult.data || []);
      setPagination(listResult.pagination || null);
      setStats(statsResult.data || stats);
    }).catch((err) => {
      if (!cancelled) setError(getErrorMessage(err));
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => { cancelled = true; };
  }, [filters, reloadKey]);

  const openDetail = async (item) => {
    setSelected(item);
    setForm(toForm(item));
    setReviewNote(item.profile?.applicationNote || "");
    setError("");
    try {
      const result = await instructorApi.get(item._id);
      setSelected(result.data);
      setForm(toForm(result.data));
      setReviewNote(result.data.profile?.applicationNote || "");
    } catch (err) { setError(getErrorMessage(err)); }
  };

  const closeDetail = () => setSelected(null);

  const saveProfile = async (event) => {
    event.preventDefault();
    if (!selected) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const payload = {
        ...form,
        experienceYears: Number(form.experienceYears),
        expertise: form.expertise.split(",").map((value) => value.trim()).filter(Boolean),
      };
      const result = await instructorApi.update(selected._id, payload);
      setSelected(result.data);
      setForm(toForm(result.data));
      setNotice(result.message);
      reload();
    } catch (err) { setError(getErrorMessage(err)); }
    finally { setSaving(false); }
  };

  const runStatusAction = async (action, message) => {
    setError(""); setNotice("");
    try {
      const result = await action();
      setSelected(result.data);
      setForm(toForm(result.data));
      setNotice(result.message || message);
      reload();
    } catch (err) { setError(getErrorMessage(err)); }
  };

  const updateApplication = (status) => {
    const labels = { approved: "duyệt", rejected: "từ chối", pending: "đưa về chờ duyệt" };
    if (!window.confirm(`Bạn có chắc muốn ${labels[status]} hồ sơ này?`)) return;
    runStatusAction(() => instructorApi.setApplicationStatus(selected._id, status, reviewNote), "Đã cập nhật trạng thái hồ sơ.");
  };

  const toggleAccount = () => {
    const next = selected.accountStatus === "locked" ? "active" : "locked";
    const label = next === "locked" ? "khóa" : "mở khóa";
    if (!window.confirm(`Bạn có chắc muốn ${label} tài khoản ${selected.fullName}?`)) return;
    runStatusAction(() => instructorApi.setAccountStatus(selected._id, next), "Đã cập nhật trạng thái tài khoản.");
  };

  return (
    <div className="stack admin-workspace admin-instructors-page">
      <section className="admin-page-heading">
        <div><span className="admin-eyebrow">ADMINISTRATION · PEOPLE</span><h1>Quản lý giảng viên</h1><p>Theo dõi hồ sơ chuyên môn, xét duyệt và kiểm soát trạng thái tài khoản giảng viên.</p></div>
        <div className="admin-heading-mark">♙</div>
      </section>

      <section className="instructor-stats-grid">
        <article className="instructor-stat"><span>Tổng giảng viên</span><strong>{stats.total}</strong></article>
        <article className="instructor-stat"><span>Đang hoạt động</span><strong>{stats.active}</strong></article>
        <article className="instructor-stat"><span>Chờ xét duyệt</span><strong>{stats.pending}</strong></article>
        <article className="instructor-stat"><span>Tài khoản đã khóa</span><strong>{stats.locked}</strong></article>
      </section>

      <section className="admin-list-section">
        <div className="admin-list-heading"><div><h2>Danh sách giảng viên</h2><p>Tìm kiếm, lọc hồ sơ và quản lý tài khoản.</p></div></div>
        <form className="filters admin-filter-bar" onSubmit={(event) => { event.preventDefault(); setFilters((old) => ({ ...old, keyword: keyword.trim(), page: 1 })); }}>
          <input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="Tìm theo họ tên hoặc email..." />
          <select aria-label="Lọc hồ sơ" value={filters.applicationStatus} onChange={(event) => setFilters((old) => ({ ...old, applicationStatus: event.target.value, page: 1 }))}>
            <option value="">Tất cả hồ sơ</option><option value="pending">Chờ xét duyệt</option><option value="approved">Đã duyệt</option><option value="rejected">Từ chối</option>
          </select>
          <select aria-label="Lọc tài khoản" value={filters.accountStatus} onChange={(event) => setFilters((old) => ({ ...old, accountStatus: event.target.value, page: 1 }))}>
            <option value="">Tất cả tài khoản</option><option value="active">Hoạt động</option><option value="locked">Đã khóa</option>
          </select>
          <select aria-label="Sắp xếp" value={`${filters.sortBy}:${filters.sortOrder}`} onChange={(event) => { const [sortBy, sortOrder] = event.target.value.split(":"); setFilters((old) => ({ ...old, sortBy, sortOrder, page: 1 })); }}>
            <option value="createdAt:desc">Đăng ký mới nhất</option><option value="createdAt:asc">Đăng ký cũ nhất</option><option value="fullName:asc">Tên A → Z</option><option value="fullName:desc">Tên Z → A</option>
          </select>
          <button className="btn">Tìm kiếm</button>
        </form>
      </section>

      <Alert type="success">{notice}</Alert><Alert>{error}</Alert>
      {loading ? <p className="muted">Đang tải danh sách giảng viên...</p> : items.length === 0 ? (
        <div className="instructor-empty"><strong>Chưa có giảng viên phù hợp</strong><span>Thử thay đổi từ khóa hoặc bộ lọc.</span></div>
      ) : (
        <div className="table-wrap admin-table-wrap"><table className="table instructor-table"><thead><tr><th>GIẢNG VIÊN</th><th>CHUYÊN MÔN</th><th>KINH NGHIỆM</th><th>HỒ SƠ</th><th>TÀI KHOẢN</th><th>THAO TÁC</th></tr></thead>
          <tbody>{items.map((item) => <tr key={item._id}>
            <td><div className="instructor-person">{item.avatarUrl ? <img src={item.avatarUrl} alt="" /> : <span className="instructor-avatar-fallback">{(item.fullName || "G").charAt(0).toUpperCase()}</span>}<div><strong>{item.fullName}</strong><small>{item.email}</small></div></div></td>
            <td><div className="instructor-expertise">{item.profile?.expertise?.length ? item.profile.expertise.slice(0, 2).map((tag) => <span key={tag}>{tag}</span>) : <small>Chưa cập nhật</small>}</div></td>
            <td>{item.profile?.experienceYears || 0} năm</td>
            <td><span className={`instructor-status ${statusClass[item.profile?.applicationStatus || "pending"]}`}>{applicationLabels[item.profile?.applicationStatus || "pending"]}</span></td>
            <td><span className={`instructor-status ${statusClass[item.accountStatus]}`}>{accountLabels[item.accountStatus]}</span></td>
            <td><button className="btn btn-sm btn-primary" onClick={() => openDetail(item)}>Chi tiết</button></td>
          </tr>)}</tbody></table></div>
      )}
      <Pagination pagination={pagination} onChange={(page) => setFilters((old) => ({ ...old, page }))} />

      {selected && <div className="instructor-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) closeDetail(); }}>
        <aside className="instructor-panel" role="dialog" aria-modal="true" aria-label="Chi tiết giảng viên">
          <header className="instructor-panel-header"><div><span className="admin-eyebrow">INSTRUCTOR MANAGEMENT</span><h2>Hồ sơ giảng viên</h2></div><button className="btn btn-sm" onClick={closeDetail} aria-label="Đóng">×</button></header>
          <div className="instructor-profile-heading">{selected.avatarUrl ? <img src={selected.avatarUrl} alt="" /> : <span className="instructor-avatar-fallback large">{(selected.fullName || "G").charAt(0).toUpperCase()}</span>}<div><strong>{selected.fullName}</strong><small>{selected.email}</small><div className="instructor-profile-badges"><span className={`instructor-status ${statusClass[selected.profile?.applicationStatus || "pending"]}`}>{applicationLabels[selected.profile?.applicationStatus || "pending"]}</span><span className={`instructor-status ${statusClass[selected.accountStatus]}`}>{accountLabels[selected.accountStatus]}</span></div></div></div>
          <form className="instructor-edit-form" onSubmit={saveProfile}>
            <h3>Thông tin cá nhân và chuyên môn</h3>
            <div className="instructor-form-grid">
              <label>Họ và tên<input required maxLength={120} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></label>
              <label>Email<input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
              <label className="full">URL ảnh đại diện<input value={form.avatarUrl} onChange={(e) => setForm({ ...form, avatarUrl: e.target.value })} /></label>
              <label>Chuyên môn<input placeholder="Node.js, React, UX..." value={form.expertise} onChange={(e) => setForm({ ...form, expertise: e.target.value })} /></label>
              <label>Số năm kinh nghiệm<input type="number" min="0" max="80" value={form.experienceYears} onChange={(e) => setForm({ ...form, experienceYears: e.target.value })} /></label>
              <label className="full">Portfolio URL<input value={form.portfolioUrl} onChange={(e) => setForm({ ...form, portfolioUrl: e.target.value })} /></label>
              <label className="full">Giới thiệu<textarea rows="5" maxLength={5000} value={form.biography} onChange={(e) => setForm({ ...form, biography: e.target.value })} /></label>
            </div>
            <button className="btn btn-primary" disabled={saving}>{saving ? "Đang lưu..." : "Lưu thay đổi"}</button>
          </form>
          <section className="instructor-review-box"><h3>Xét duyệt hồ sơ</h3><label>Ghi chú<textarea rows="3" maxLength={2000} value={reviewNote} onChange={(e) => setReviewNote(e.target.value)} /></label><div className="instructor-actions"><button className="btn btn-primary" disabled={selected.profile?.applicationStatus === "approved"} onClick={() => updateApplication("approved")}>Duyệt</button><button className="btn" disabled={selected.profile?.applicationStatus === "pending"} onClick={() => updateApplication("pending")}>Chờ duyệt</button><button className="btn btn-danger" disabled={selected.profile?.applicationStatus === "rejected"} onClick={() => updateApplication("rejected")}>Từ chối</button></div></section>
          <section className="instructor-review-box"><h3>Trạng thái tài khoản</h3><p>Tài khoản bị khóa sẽ không thể đăng nhập; các refresh token hiện tại cũng bị thu hồi.</p><button className={`btn ${selected.accountStatus === "locked" ? "btn-primary" : "btn-danger"}`} onClick={toggleAccount}>{selected.accountStatus === "locked" ? "Mở khóa tài khoản" : "Khóa tài khoản"}</button></section>
        </aside>
      </div>}
    </div>
  );
}
