import { useEffect, useRef, useState } from "react";
import { Users, UserCheck, UserX, Search, RefreshCw, RotateCcw, Eye, X, Save, Lock, Unlock, GraduationCap, UserRound, BookOpen, ShieldCheck } from "lucide-react";
import { studentApi } from "../api/services";
import { getErrorMessage } from "../api/client";
import Alert from "../components/Alert";
import Pagination from "../components/Pagination";
import "./StudentsPage.css";

const INITIAL_FILTERS = {
  keyword: "",
  accountStatus: "",
  sortBy: "createdAt",
  sortOrder: "desc",
  page: 1,
};

const EMPTY_STATS = { total: 0, active: 0, locked: 0 };
const EMPTY_FORM = { fullName: "", email: "", avatarUrl: "" };
const PAGE_SIZE = 10;

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("vi-VN");
};

const toForm = (student) => ({
  fullName: student.fullName || "",
  email: student.email || "",
  avatarUrl: student.avatarUrl || "",
});

function StudentAvatar({ student, large = false }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => { setFailed(false); }, [student.avatarUrl]);

  return (
    <div className={`cgn-as-avatar ${large ? "large" : ""}`}>
      {student.avatarUrl && !failed ? (
        <img src={student.avatarUrl} alt="" onError={() => setFailed(true)} />
      ) : (
        <span>{(student.fullName || "H").trim().charAt(0).toUpperCase() || "H"}</span>
      )}
    </div>
  );
}

function Status({ status, enrollment = false }) {
  const labels = enrollment
    ? { active: "Đang học", revoked: "Đã thu hồi quyền", refunded: "Đã hoàn tiền" }
    : { active: "Hoạt động", locked: "Đã khóa" };

  return (
    <span className={`cgn-as-status status-${status}`}>
      <i /> {labels[status] || "Không xác định"}
    </span>
  );
}

export default function StudentsPage() {
  const [filters, setFilters] = useState({ ...INITIAL_FILTERS });
  const [keyword, setKeyword] = useState("");
  const [items, setItems] = useState([]);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [pagination, setPagination] = useState(null);

  const [loading, setLoading] = useState(true);
  const [statsLoading, setStatsLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  const [error, setError] = useState("");
  const [statsError, setStatsError] = useState("");
  const [notice, setNotice] = useState("");

  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailReady, setDetailReady] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [detailNotice, setDetailNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [statusUpdating, setStatusUpdating] = useState(false);

  const [tab, setTab] = useState("profile");

  const [courses, setCourses] = useState([]);
  const [coursePage, setCoursePage] = useState(1);
  const [courseStatus, setCourseStatus] = useState("all");
  const [coursePagination, setCoursePagination] = useState(null);
  const [coursesLoading, setCoursesLoading] = useState(false);
  const [coursesError, setCoursesError] = useState("");
  const [courseReload, setCourseReload] = useState(0);

  const detailRequest = useRef(0);
  const actionLock = useRef(false);
  const closeButtonRef = useRef(null);

  const busy = saving || statusUpdating;
  const panelOpen = Boolean(selected);
  const selectedId = selected?._id;

  const hasFilters = Boolean(
    keyword || filters.keyword || filters.accountStatus ||
    filters.sortBy !== "createdAt" || filters.sortOrder !== "desc" || filters.page !== 1
  );

  const reload = () => setReloadKey((value) => value + 1);

  // LOAD STUDENTS
  useEffect(() => {
    let cancelled = false;

    async function loadStudents() {
      setLoading(true);
      setError("");

      try {
        const result = await studentApi.list({ ...filters, limit: PAGE_SIZE });

        if (cancelled) return;

        const totalPages = Math.max(1, result.pagination?.totalPages || 1);

        if (filters.page > totalPages) {
          setFilters((previous) => ({ ...previous, page: totalPages }));
          return;
        }

        setItems(Array.isArray(result.data) ? result.data : []);
        setPagination(result.pagination || null);
      } catch (err) {
        if (cancelled) return;

        setItems([]);
        setPagination(null);
        setError(getErrorMessage(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadStudents();
    return () => { cancelled = true; };
  }, [filters, reloadKey]);

  // LOAD STATISTICS
  useEffect(() => {
    let cancelled = false;

    async function loadStats() {
      setStatsLoading(true);
      setStatsError("");

      try {
        const result = await studentApi.stats();
        if (!cancelled) setStats({ ...EMPTY_STATS, ...(result.data || {}) });
      } catch (err) {
        if (!cancelled) setStatsError(getErrorMessage(err));
      } finally {
        if (!cancelled) setStatsLoading(false);
      }
    }

    loadStats();
    return () => { cancelled = true; };
  }, [reloadKey]);

  // SEARCH / FILTER
  const handleSearch = (event) => {
    event.preventDefault();
    setFilters((previous) => ({ ...previous, keyword: keyword.trim(), page: 1 }));
  };

  const changeStatus = (value) => {
    setFilters((previous) => ({ ...previous, accountStatus: value, page: 1 }));
  };

  const resetFilters = () => {
    setKeyword("");
    setFilters({ ...INITIAL_FILTERS });
  };

  // VIEW STUDENT DETAIL
  const openDetail = async (student) => {
    if (actionLock.current) return;

    const requestId = ++detailRequest.current;

    setSelected(student);
    setForm(toForm(student));
    setTab("profile");
    setCourses([]);
    setCoursePage(1);
    setCourseStatus("all");
    setCoursePagination(null);
    setCoursesError("");
    setDetailLoading(true);
    setDetailReady(false);
    setDetailError("");
    setDetailNotice("");

    try {
      const result = await studentApi.get(student._id);

      if (requestId !== detailRequest.current) return;
      if (!result.data) throw new Error("Không tìm thấy học viên.");

      setSelected(result.data);
      setForm(toForm(result.data));
      setDetailReady(true);
    } catch (err) {
      if (requestId === detailRequest.current) setDetailError(getErrorMessage(err));
    } finally {
      if (requestId === detailRequest.current) setDetailLoading(false);
    }
  };

  const closeDetail = () => {
    if (actionLock.current) return;

    detailRequest.current += 1;
    setSelected(null);
    setDetailReady(false);
    setDetailLoading(false);
    setDetailError("");
    setDetailNotice("");
    setCourses([]);
    setCoursePagination(null);
  };

  // LOCK BODY SCROLL / ESCAPE
  useEffect(() => {
    if (!panelOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    const onKeyDown = (event) => {
      if (event.key === "Escape" && !actionLock.current) {
        detailRequest.current += 1;
        setSelected(null);
        setDetailReady(false);
        setDetailLoading(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [panelOpen]);

  // LOAD STUDENT COURSES ONLY WHEN NEEDED
  useEffect(() => {
    if (!selectedId || !detailReady || tab !== "courses") return;

    let cancelled = false;

    async function loadCourses() {
      setCoursesLoading(true);
      setCoursesError("");

      try {
        const result = await studentApi.courses(selectedId, {
          page: coursePage,
          limit: 5,
          status: courseStatus,
        });

        if (cancelled) return;

        const totalPages = Math.max(1, result.pagination?.totalPages || 1);

        if (coursePage > totalPages) {
          setCoursePage(totalPages);
          return;
        }

        setCourses(Array.isArray(result.data) ? result.data : []);
        setCoursePagination(result.pagination || null);
      } catch (err) {
        if (!cancelled) {
          setCourses([]);
          setCoursePagination(null);
          setCoursesError(getErrorMessage(err));
        }
      } finally {
        if (!cancelled) setCoursesLoading(false);
      }
    }

    loadCourses();

    return () => { cancelled = true; };
  }, [selectedId, detailReady, tab, coursePage, courseStatus, courseReload]);

  // UPDATE PROFILE
  const updateField = (field, value) => {
    setForm((previous) => ({ ...previous, [field]: value }));
    setDetailError("");
    setDetailNotice("");
  };

  const saveProfile = async (event) => {
    event.preventDefault();

    if (!selected || !detailReady || actionLock.current) return;

    if (!form.fullName.trim()) {
      setDetailError("Vui lòng nhập họ và tên.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setDetailError("Email không hợp lệ.");
      return;
    }

    if (form.avatarUrl.trim() && !/^https?:\/\//i.test(form.avatarUrl.trim())) {
      setDetailError("URL ảnh đại diện phải bắt đầu bằng http:// hoặc https://.");
      return;
    }

    if (form.email.trim().toLowerCase() !== selected.email.toLowerCase()) {
      if (!window.confirm("Bạn đang thay đổi email đăng nhập của học viên. Bạn có chắc chắn muốn tiếp tục không?")) return;
    }

    actionLock.current = true;
    setSaving(true);
    setDetailError("");
    setDetailNotice("");

    try {
      const result = await studentApi.update(selected._id, {
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        avatarUrl: form.avatarUrl.trim(),
      });

      setSelected(result.data);
      setForm(toForm(result.data));
      setDetailNotice(result.message || "Cập nhật thông tin thành công.");
      setNotice(result.message || "Cập nhật thông tin học viên thành công.");
      reload();
    } catch (err) {
      setDetailError(getErrorMessage(err));
    } finally {
      actionLock.current = false;
      setSaving(false);
    }
  };

  // LOCK / UNLOCK
  const toggleAccountStatus = async () => {
    if (!selected || !detailReady || actionLock.current) return;
    if (!["active", "locked"].includes(selected.accountStatus)) return;

    const nextStatus = selected.accountStatus === "locked" ? "active" : "locked";
    const action = nextStatus === "locked" ? "khóa" : "mở khóa";

    if (!window.confirm(`Bạn có chắc chắn muốn ${action} tài khoản "${selected.fullName}" không?`)) return;

    actionLock.current = true;
    setStatusUpdating(true);
    setDetailError("");
    setDetailNotice("");

    try {
      const result = await studentApi.setAccountStatus(selected._id, nextStatus);

      setSelected(result.data);
      setDetailNotice(result.message || `Đã ${action} tài khoản thành công.`);
      setNotice(result.message || `Đã ${action} tài khoản học viên thành công.`);
      reload();
    } catch (err) {
      setDetailError(getErrorMessage(err));
    } finally {
      actionLock.current = false;
      setStatusUpdating(false);
    }
  };

  const statCards = [
    { label: "Tổng học viên", value: stats.total, icon: Users, color: "purple", filter: "", description: "Tất cả tài khoản học viên" },
    { label: "Đang hoạt động", value: stats.active, icon: UserCheck, color: "green", filter: "active", description: "Tài khoản được phép hoạt động" },
    { label: "Tài khoản đã khóa", value: stats.locked, icon: UserX, color: "red", filter: "locked", description: "Tài khoản bị hạn chế truy cập" },
  ];

  return (
    <div className="cgn-admin-students">

      {/* HEADER */}
      <header className="cgn-as-header">
        <div>
          <span className="cgn-as-eyebrow"><Users size={15} /> QUẢN TRỊ HỆ THỐNG</span>
          <h1>Quản lý học viên</h1>
          <p>Quản lý tài khoản, thông tin cá nhân và theo dõi quá trình học tập của học viên.</p>
        </div>

        <div className="cgn-as-header-icon"><GraduationCap size={37} strokeWidth={1.6} /></div>
      </header>

      {/* STATISTICS */}
      <section className="cgn-as-stats">
        {statCards.map(({ label, value, icon: Icon, color, filter, description }) => (
          <button key={label} type="button" className={`cgn-as-stat ${color} ${filters.accountStatus === filter ? "selected" : ""}`} onClick={() => changeStatus(filter)} aria-pressed={filters.accountStatus === filter}>
            <div className="cgn-as-stat-top">
              <span>{label}</span>
              <div className="cgn-as-stat-icon"><Icon size={21} /></div>
            </div>
            <strong>{statsLoading ? "..." : statsError ? "—" : Number(value || 0).toLocaleString("vi-VN")}</strong>
            <small>{description}</small>
          </button>
        ))}
      </section>

      <Alert>{statsError}</Alert>
      <Alert>{error}</Alert>
      <Alert type="success">{notice}</Alert>

      {/* STUDENT LIST */}
      <section className="cgn-as-list-panel">
        <div className="cgn-as-list-heading">
          <div className="cgn-as-list-title">
            <span className="cgn-as-section-icon"><Users size={21} /></span>
            <div>
              <h2>Danh sách học viên</h2>
              <p>Tìm kiếm, xem hồ sơ và quản lý tài khoản học viên.</p>
            </div>
          </div>

          <div className="cgn-as-list-tools">
            <span className="cgn-as-total">{loading || error ? "—" : pagination?.total ?? items.length} học viên</span>
            <button type="button" className="cgn-as-icon-button" disabled={loading} title="Làm mới" aria-label="Làm mới" onClick={reload}>
              <RefreshCw size={17} className={loading ? "cgn-as-spin" : ""} />
            </button>
          </div>
        </div>

        {/* FILTERS */}
        <form className="cgn-as-filters" onSubmit={handleSearch}>
          <div className="cgn-as-search">
            <Search size={17} />
            <input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="Tìm theo họ tên hoặc email..." aria-label="Tìm kiếm học viên" />

            {keyword && (
              <button type="button" aria-label="Xóa từ khóa" onClick={() => {
                setKeyword("");
                setFilters((previous) => ({ ...previous, keyword: "", page: 1 }));
              }}><X size={15} /></button>
            )}
          </div>

          <select value={filters.accountStatus} aria-label="Lọc trạng thái" onChange={(event) => changeStatus(event.target.value)}>
            <option value="">Tất cả trạng thái</option>
            <option value="active">Đang hoạt động</option>
            <option value="locked">Đã khóa</option>
          </select>

          <select value={`${filters.sortBy}:${filters.sortOrder}`} aria-label="Sắp xếp" onChange={(event) => {
            const [sortBy, sortOrder] = event.target.value.split(":");
            setFilters((previous) => ({ ...previous, sortBy, sortOrder, page: 1 }));
          }}>
            <option value="createdAt:desc">Mới nhất</option>
            <option value="createdAt:asc">Cũ nhất</option>
            <option value="fullName:asc">Tên A – Z</option>
            <option value="fullName:desc">Tên Z – A</option>
          </select>

          <button type="submit" className="cgn-as-primary"><Search size={15} /> Tìm kiếm</button>

          {hasFilters && (
            <button type="button" className="cgn-as-secondary" onClick={resetFilters}><RotateCcw size={15} /> Đặt lại</button>
          )}
        </form>

        {/* TABLE */}
        {loading ? (
          <div className="cgn-as-empty">
            <RefreshCw size={30} className="cgn-as-spin" />
            <h3>Đang tải danh sách học viên...</h3>
          </div>
        ) : error ? (
          <div className="cgn-as-empty">
            <RefreshCw size={30} />
            <h3>Không thể tải dữ liệu</h3>
            <button type="button" className="cgn-as-secondary" onClick={reload}>Thử lại</button>
          </div>
        ) : items.length === 0 ? (
          <div className="cgn-as-empty">
            <span className="cgn-as-empty-icon"><Users size={30} /></span>
            <h3>{hasFilters ? "Không tìm thấy học viên phù hợp" : "Chưa có học viên"}</h3>
            <p>{hasFilters ? "Hãy thử thay đổi từ khóa hoặc bộ lọc." : "Học viên sẽ xuất hiện sau khi đăng ký tài khoản."}</p>
            {hasFilters && <button type="button" className="cgn-as-secondary" onClick={resetFilters}>Đặt lại bộ lọc</button>}
          </div>
        ) : (
          <div className="cgn-as-table-wrap">
            <table className="cgn-as-table">
              <thead>
                <tr>
                  <th>STT</th>
                  <th>Học viên</th>
                  <th>Đã đăng ký</th>
                  <th>Đang học</th>
                  <th>Ngày tạo tài khoản</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>

              <tbody>
                {items.map((student, index) => (
                  <tr key={student._id}>
                    <td className="cgn-as-muted">{(filters.page - 1) * PAGE_SIZE + index + 1}</td>

                    <td>
                      <div className="cgn-as-person">
                        <StudentAvatar student={student} />
                        <div>
                          <strong>{student.fullName}</strong>
                          <small>{student.email}</small>
                        </div>
                      </div>
                    </td>

                    <td><span className="cgn-as-count">{student.totalCourses || 0} khóa</span></td>
                    <td><span className="cgn-as-count green">{student.activeCourses || 0} khóa</span></td>
                    <td className="cgn-as-date">{formatDate(student.createdAt)}</td>
                    <td><Status status={student.accountStatus} /></td>

                    <td>
                      <button type="button" className="cgn-as-detail-button" onClick={() => openDetail(student)}><Eye size={15} /> Chi tiết</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loading && !error && items.length > 0 && (
          <div className="cgn-as-footer">
            <p>Hiển thị {(filters.page - 1) * PAGE_SIZE + 1} – {(filters.page - 1) * PAGE_SIZE + items.length} trong tổng số {pagination?.total ?? items.length} học viên</p>
            <Pagination pagination={pagination} onChange={(page) => setFilters((previous) => ({ ...previous, page }))} />
          </div>
        )}
      </section>

      {/* DETAIL DRAWER */}
      {selected && (
        <div className="cgn-as-overlay" onMouseDown={(event) => {
          if (event.target === event.currentTarget) closeDetail();
        }}>
          <aside className="cgn-as-panel" role="dialog" aria-modal="true" aria-labelledby="cgn-as-panel-title">

            <header className="cgn-as-panel-header">
              <div>
                <span className="cgn-as-eyebrow"><UserRound size={14} /> QUẢN LÝ HỌC VIÊN</span>
                <h2 id="cgn-as-panel-title">Hồ sơ học viên</h2>
              </div>

              <button ref={closeButtonRef} type="button" className="cgn-as-icon-button" disabled={busy} aria-label="Đóng" onClick={closeDetail}><X size={21} /></button>
            </header>

            <div className="cgn-as-panel-body">
              <div className="cgn-as-profile">
                <StudentAvatar student={selected} large />
                <div>
                  <h3>{selected.fullName}</h3>
                  <p>{selected.email}</p>
                  <Status status={selected.accountStatus} />
                </div>
              </div>

              <Alert>{detailError}</Alert>
              <Alert type="success">{detailNotice}</Alert>

              {detailLoading ? (
                <div className="cgn-as-empty">
                  <RefreshCw size={28} className="cgn-as-spin" />
                  <p>Đang tải hồ sơ học viên...</p>
                </div>
              ) : !detailReady ? (
                <div className="cgn-as-empty">
                  <h3>Không thể tải hồ sơ học viên</h3>
                  <button type="button" className="cgn-as-secondary" onClick={() => openDetail(selected)}>Thử lại</button>
                </div>
              ) : (
                <>
                  {/* STUDENT OVERVIEW */}
                  <div className="cgn-as-overview">
                    <div><strong>{selected.totalCourses || 0}</strong><span>Đã đăng ký</span></div>
                    <div><strong>{selected.activeCourses || 0}</strong><span>Đang học</span></div>
                    <div><strong>{selected.revokedCourses || 0}</strong><span>Đã thu hồi</span></div>
                    <div><strong>{selected.refundedCourses || 0}</strong><span>Đã hoàn tiền</span></div>
                  </div>

                  {/* TABS */}
                  <div className="cgn-as-tabs">
                    <button type="button" disabled={busy} className={tab === "profile" ? "active" : ""} onClick={() => setTab("profile")}><UserRound size={16} /> Thông tin cá nhân</button>
                    <button type="button" disabled={busy} className={tab === "courses" ? "active" : ""} onClick={() => setTab("courses")}><BookOpen size={16} /> Khóa học đã đăng ký</button>
                  </div>

                  {tab === "profile" && (
                    <>
                      <form className="cgn-as-edit-form" onSubmit={saveProfile}>
                        <div className="cgn-as-section-heading">
                          <span className="cgn-as-section-icon"><UserRound size={20} /></span>
                          <div>
                            <h3>Thông tin cá nhân</h3>
                            <p>Cập nhật thông tin tài khoản học viên.</p>
                          </div>
                        </div>

                        <fieldset disabled={busy} className="cgn-as-fieldset">
                          <div className="cgn-as-form-grid">
                            <label>
                              <span>Họ và tên <b>*</b></span>
                              <input required maxLength={120} value={form.fullName} onChange={(event) => updateField("fullName", event.target.value)} />
                            </label>

                            <label>
                              <span>Email <b>*</b></span>
                              <input required type="email" maxLength={254} value={form.email} onChange={(event) => updateField("email", event.target.value)} />
                            </label>

                            <label className="full">
                              <span>URL ảnh đại diện</span>
                              <input maxLength={2048} value={form.avatarUrl} placeholder="https://..." onChange={(event) => updateField("avatarUrl", event.target.value)} />
                            </label>

                            <label>
                              <span>Ngày tạo tài khoản</span>
                              <input readOnly value={formatDate(selected.createdAt)} />
                            </label>

                            <label>
                              <span>Cập nhật gần nhất</span>
                              <input readOnly value={formatDate(selected.updatedAt)} />
                            </label>
                          </div>
                        </fieldset>

                        <div className="cgn-as-form-actions">
                          <button type="button" className="cgn-as-secondary" disabled={busy} onClick={() => {
                            setForm(toForm(selected));
                            setDetailError("");
                          }}>Hoàn tác</button>

                          <button type="submit" className="cgn-as-primary" disabled={busy}>
                            {saving ? <RefreshCw size={16} className="cgn-as-spin" /> : <Save size={16} />}
                            {saving ? "Đang lưu..." : "Lưu thay đổi"}
                          </button>
                        </div>
                      </form>

                      <section className="cgn-as-account-panel">
                        <div className="cgn-as-section-heading">
                          <span className="cgn-as-section-icon"><ShieldCheck size={20} /></span>
                          <div>
                            <h3>Quản lý tài khoản</h3>
                            <p>Kiểm soát quyền truy cập hệ thống của học viên.</p>
                          </div>
                        </div>

                        <div className="cgn-as-account-status">
                          <strong>Trạng thái hiện tại</strong>
                          <Status status={selected.accountStatus} />
                        </div>

                        <p>{selected.accountStatus === "locked"
                          ? "Tài khoản đang bị khóa. Mở khóa để học viên có thể đăng nhập và tiếp tục học."
                          : "Khi khóa tài khoản, học viên không thể đăng nhập hoặc sử dụng các chức năng yêu cầu xác thực. Các khóa học và tiến độ đã lưu vẫn được giữ nguyên."}</p>

                        <button type="button" className={selected.accountStatus === "locked" ? "cgn-as-unlock" : "cgn-as-lock"} disabled={busy || !["active", "locked"].includes(selected.accountStatus)} onClick={toggleAccountStatus}>
                          {statusUpdating ? <RefreshCw size={16} className="cgn-as-spin" /> : selected.accountStatus === "locked" ? <Unlock size={16} /> : <Lock size={16} />}
                          {statusUpdating ? "Đang xử lý..." : selected.accountStatus === "locked" ? "Mở khóa tài khoản" : "Khóa tài khoản"}
                        </button>
                      </section>
                    </>
                  )}

                  {/* ENROLLED COURSES TAB */}
                  {tab === "courses" && (
                    <section className="cgn-as-courses-panel">
                      <div className="cgn-as-courses-heading">
                        <div>
                          <h3>Khóa học của học viên</h3>
                          <p>Xem trạng thái đăng ký và tiến độ học tập.</p>
                        </div>

                        <select value={courseStatus} aria-label="Lọc trạng thái khóa học" onChange={(event) => {
                          setCourseStatus(event.target.value);
                          setCoursePage(1);
                        }}>
                          <option value="all">Tất cả trạng thái</option>
                          <option value="active">Đang học</option>
                          <option value="revoked">Đã thu hồi quyền</option>
                          <option value="refunded">Đã hoàn tiền</option>
                        </select>
                      </div>

                      <Alert>{coursesError}</Alert>

                      {coursesLoading ? (
                        <div className="cgn-as-empty">
                          <RefreshCw size={26} className="cgn-as-spin" />
                          <p>Đang tải khóa học...</p>
                        </div>
                      ) : coursesError ? (
                        <div className="cgn-as-empty">
                          <button type="button" className="cgn-as-secondary" onClick={() => setCourseReload((value) => value + 1)}>Thử lại</button>
                        </div>
                      ) : courses.length === 0 ? (
                        <div className="cgn-as-empty">
                          <BookOpen size={30} />
                          <h3>Không có khóa học phù hợp</h3>
                          <p>Học viên chưa đăng ký khóa học ở trạng thái này.</p>
                        </div>
                      ) : (
                        <div className="cgn-as-course-list">
                          {courses.map((course) => (
                            <article key={course.enrollmentId} className="cgn-as-course-card">
                              <div className="cgn-as-course-top">
                                <div className="cgn-as-course-cover">
                                  {course.coverImageUrl ? (
                                    <img src={course.coverImageUrl} alt="" onError={(event) => { event.currentTarget.style.display = "none"; }} />
                                  ) : <BookOpen size={25} />}
                                </div>

                                <div className="cgn-as-course-info">
                                  <h4>{course.title}</h4>
                                  <small>Đăng ký: {formatDate(course.enrolledAt)}</small>
                                  <Status status={course.status} enrollment />
                                </div>
                              </div>

                              <div className="cgn-as-progress-heading">
                                <span>Tiến độ học tập</span>
                                <strong>{course.progressPercentage}%</strong>
                              </div>

                              <div className="cgn-as-progress-track" role="progressbar" aria-label={`Tiến độ ${course.title}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={course.progressPercentage}>
                                <div style={{ width: `${Math.min(100, Math.max(0, course.progressPercentage))}%` }} />
                              </div>

                              <small className="cgn-as-muted">{course.completedLessons}/{course.totalLessons} bài video đã hoàn thành</small>
                            </article>
                          ))}
                        </div>
                      )}

                      {!coursesLoading && !coursesError && (
                        <Pagination pagination={coursePagination} onChange={setCoursePage} />
                      )}

                      <p className="cgn-as-course-note">Để thu hồi hoặc khôi phục quyền học của từng khóa, sử dụng trang Đăng ký học.</p>
                    </section>
                  )}
                </>
              )}
            </div>

            <footer className="cgn-as-panel-footer">
              <button type="button" className="cgn-as-secondary" disabled={busy} onClick={closeDetail}>Đóng hồ sơ</button>
            </footer>
          </aside>
        </div>
      )}
    </div>
  );
}
