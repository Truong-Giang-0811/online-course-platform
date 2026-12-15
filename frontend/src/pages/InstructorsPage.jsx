import { useEffect, useRef, useState } from "react";
import { Users, UserCheck, UserX, Search, RefreshCw, RotateCcw, Eye, X, Save, Lock, Unlock, GraduationCap, UserRound, ShieldCheck } from "lucide-react";
import { getErrorMessage } from "../api/client";
import { instructorApi } from "../api/services";
import Alert from "../components/Alert";
import Pagination from "../components/Pagination";
import "./InstructorsPage.css";

const INITIAL_FILTERS = {
  keyword: "",
  accountStatus: "",
  sortBy: "createdAt",
  sortOrder: "desc",
  page: 1,
};

const EMPTY_FORM = {
  fullName: "",
  email: "",
  avatarUrl: "",
  phone: "",
  expertise: "",
  experienceYears: 0,
  experienceLabel: "",
  proposedCourse: "",
  biography: "",
  portfolioUrl: "",
};

const EMPTY_STATS = { total: 0, active: 0, locked: 0 };
const PAGE_SIZE = 10;

const EXPERIENCE_OPTIONS = ["", "Dưới 1 năm", "1 - 3 năm", "3 - 5 năm", "Trên 5 năm"];

const toForm = (item) => ({
  fullName: item.fullName || "",
  email: item.email || "",
  avatarUrl: item.avatarUrl || "",
  phone: item.profile?.phone || "",
  expertise: (item.profile?.expertise || []).join(", "),
  experienceYears: item.profile?.experienceYears ?? 0,
  experienceLabel: item.profile?.experienceLabel || "",
  proposedCourse: item.profile?.proposedCourse || "",
  biography: item.profile?.biography || "",
  portfolioUrl: item.profile?.portfolioUrl || "",
});

const getExperienceText = (profile) => {
  if (!profile) return "Chưa cập nhật";
  if (profile.experienceLabel) return profile.experienceLabel;
  if (profile.experienceYears != null) return `${profile.experienceYears} năm`;
  return "Chưa cập nhật";
};

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("vi-VN");
};

// AVATAR
function InstructorAvatar({ item, large = false }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [item.avatarUrl]);

  return (
    <div className={`cgn-ai-avatar ${large ? "large" : ""}`}>
      {item.avatarUrl && !failed ? (
        <img src={item.avatarUrl} alt="" onError={() => setFailed(true)} />
      ) : (
        <span>{(item.fullName || "G").trim().charAt(0).toUpperCase() || "G"}</span>
      )}
    </div>
  );
}

// ACCOUNT STATUS
function AccountStatus({ status }) {
  const label = {
    active: "Hoạt động",
    locked: "Đã khóa",
  }[status] || "Không xác định";

  return (
    <span className={`cgn-ai-status ${status === "active" ? "active" : status === "locked" ? "locked" : "unknown"}`}>
      <i /> {label}
    </span>
  );
}

export default function InstructorsPage() {
  const [filters, setFilters] = useState({ ...INITIAL_FILTERS });
  const [keyword, setKeyword] = useState("");

  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [stats, setStats] = useState(EMPTY_STATS);

  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });

  const [loading, setLoading] = useState(true);
  const [statsLoading, setStatsLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailReady, setDetailReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusUpdating, setStatusUpdating] = useState(false);

  const [error, setError] = useState("");
  const [statsError, setStatsError] = useState("");
  const [notice, setNotice] = useState("");
  const [detailError, setDetailError] = useState("");
  const [detailNotice, setDetailNotice] = useState("");

  const [reloadKey, setReloadKey] = useState(0);
  const detailRequestRef = useRef(0);
  const closeButtonRef = useRef(null);

  const busy = saving || statusUpdating;
  const panelOpen = Boolean(selected);

  const reload = () => setReloadKey((value) => value + 1);

  const hasFilters = Boolean(
    keyword || filters.keyword || filters.accountStatus ||
    filters.sortBy !== "createdAt" ||
    filters.sortOrder !== "desc" ||
    filters.page !== 1
  );

  // LOAD LIST
  useEffect(() => {
    let cancelled = false;

    async function loadList() {
      setLoading(true);
      setError("");

      try {
        const result = await instructorApi.list({ ...filters, limit: PAGE_SIZE });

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
        setError(getErrorMessage(err, "Không thể tải danh sách giảng viên."));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadList();

    return () => { cancelled = true; };
  }, [filters, reloadKey]);

  // LOAD STATISTICS
  // Không gọi lại API thống kê mỗi khi tìm kiếm hoặc chuyển trang.
  useEffect(() => {
    let cancelled = false;

    async function loadStats() {
      setStatsLoading(true);
      setStatsError("");

      try {
        const result = await instructorApi.stats();

        if (!cancelled) {
          setStats(result.data || EMPTY_STATS);
        }
      } catch (err) {
        if (!cancelled) {
          setStatsError(getErrorMessage(err, "Không thể tải thống kê giảng viên."));
        }
      } finally {
        if (!cancelled) setStatsLoading(false);
      }
    }

    loadStats();

    return () => { cancelled = true; };
  }, [reloadKey]);

  // DETAIL PANEL
  const openDetail = async (item) => {
    const requestId = ++detailRequestRef.current;

    setSelected(item);
    setForm(toForm(item));
    setDetailLoading(true);
    setDetailReady(false);
    setDetailError("");
    setDetailNotice("");

    try {
      const result = await instructorApi.get(item._id);

      if (requestId !== detailRequestRef.current) return;

      if (!result.data) {
        throw new Error("Không tìm thấy hồ sơ giảng viên.");
      }

      setSelected(result.data);
      setForm(toForm(result.data));
      setDetailReady(true);
    } catch (err) {
      if (requestId === detailRequestRef.current) {
        setDetailError(getErrorMessage(err, "Không thể tải hồ sơ giảng viên."));
      }
    } finally {
      if (requestId === detailRequestRef.current) {
        setDetailLoading(false);
      }
    }
  };

  const closeDetail = () => {
    if (busy) return;

    detailRequestRef.current += 1;
    setSelected(null);
    setForm({ ...EMPTY_FORM });
    setDetailLoading(false);
    setDetailReady(false);
    setDetailError("");
    setDetailNotice("");
  };

  // Khóa cuộn trang nền khi mở hồ sơ.
  useEffect(() => {
    if (!panelOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [panelOpen]);

  // Đóng panel bằng Escape.
  useEffect(() => {
    if (!panelOpen) return;

    const handleKeyDown = (event) => {
      if (event.key !== "Escape" || busy) return;

      detailRequestRef.current += 1;
      setSelected(null);
      setDetailReady(false);
      setDetailLoading(false);
      setDetailError("");
      setDetailNotice("");
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [panelOpen, busy]);

  const updateField = (field, value) => {
    setForm((previous) => ({ ...previous, [field]: value }));
    setDetailError("");
    setDetailNotice("");
  };

  // SAVE PROFILE
  const saveProfile = async (event) => {
    event.preventDefault();

    if (!selected || !detailReady || busy) return;

    if (!form.fullName.trim()) {
      setDetailError("Vui lòng nhập họ và tên.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setDetailError("Email không hợp lệ.");
      return;
    }

    const experienceYears = Number(form.experienceYears);

    if (!Number.isFinite(experienceYears) || experienceYears < 0 || experienceYears > 80) {
      setDetailError("Số năm kinh nghiệm phải nằm trong khoảng từ 0 đến 80.");
      return;
    }

    const payload = {
      fullName: form.fullName.trim(),
      email: form.email.trim(),
      avatarUrl: form.avatarUrl.trim(),
      phone: form.phone.trim(),
      expertise: form.expertise.split(",").map((value) => value.trim()).filter(Boolean),
      experienceYears,
      experienceLabel: form.experienceLabel,
      proposedCourse: form.proposedCourse.trim(),
      biography: form.biography.trim(),
      portfolioUrl: form.portfolioUrl.trim(),
    };

    setSaving(true);
    setDetailError("");
    setDetailNotice("");
    setNotice("");

    try {
      const result = await instructorApi.update(selected._id, payload);

      setSelected(result.data);
      setForm(toForm(result.data));

      const message = result.message || "Cập nhật hồ sơ giảng viên thành công.";

      setDetailNotice(message);
      setNotice(message);
      reload();
    } catch (err) {
      setDetailError(getErrorMessage(err, "Không thể cập nhật hồ sơ giảng viên."));
    } finally {
      setSaving(false);
    }
  };

  // LOCK / UNLOCK ACCOUNT
  const toggleAccount = async () => {
    if (!selected || !detailReady || busy) return;
    if (!["active", "locked"].includes(selected.accountStatus)) return;

    const nextStatus = selected.accountStatus === "locked" ? "active" : "locked";
    const action = nextStatus === "locked" ? "khóa" : "mở khóa";

    if (!window.confirm(`Bạn có chắc chắn muốn ${action} tài khoản "${selected.fullName}" không?`)) return;

    setStatusUpdating(true);
    setDetailError("");
    setDetailNotice("");
    setNotice("");

    try {
      const result = await instructorApi.setAccountStatus(selected._id, nextStatus);

      setSelected(result.data);

      // Không ghi đè các trường hồ sơ đang chỉnh sửa.
      const message = result.message || `Đã ${action} tài khoản giảng viên thành công.`;

      setDetailNotice(message);
      setNotice(message);
      reload();
    } catch (err) {
      setDetailError(getErrorMessage(err, "Không thể thay đổi trạng thái tài khoản."));
    } finally {
      setStatusUpdating(false);
    }
  };

  // FILTERS
  const handleSearch = (event) => {
    event.preventDefault();

    setFilters((previous) => ({
      ...previous,
      keyword: keyword.trim(),
      page: 1,
    }));
  };

  const changeAccountFilter = (value) => {
    setFilters((previous) => ({
      ...previous,
      accountStatus: value,
      page: 1,
    }));
  };

  const changeSort = (value) => {
    const [sortBy, sortOrder] = value.split(":");

    setFilters((previous) => ({
      ...previous,
      sortBy,
      sortOrder,
      page: 1,
    }));
  };

  const resetFilters = () => {
    setKeyword("");
    setFilters({ ...INITIAL_FILTERS });
  };

  const statsCards = [
    {
      label: "Tổng giảng viên",
      value: stats.total,
      description: "Tất cả tài khoản giảng viên",
      icon: Users,
      color: "purple",
      filter: "",
    },
    {
      label: "Đang hoạt động",
      value: stats.active,
      description: "Tài khoản được phép hoạt động",
      icon: UserCheck,
      color: "green",
      filter: "active",
    },
    {
      label: "Tài khoản đã khóa",
      value: stats.locked,
      description: "Tài khoản bị hạn chế truy cập",
      icon: UserX,
      color: "red",
      filter: "locked",
    },
  ];

  return (
    <div className="cgn-admin-instructors">

      {/* HEADER */}
      <section className="cgn-ai-header">
        <div className="cgn-ai-heading">
          <span className="cgn-ai-eyebrow">
            <Users size={15} /> QUẢN TRỊ HỆ THỐNG
          </span>

          <h1>Quản lý giảng viên</h1>
          <p>Quản lý thông tin chuyên môn, hồ sơ và trạng thái tài khoản giảng viên trên CGNdemy.</p>
        </div>

        <div className="cgn-ai-header-icon">
          <GraduationCap size={37} strokeWidth={1.6} />
        </div>
      </section>

      {/* STATISTICS */}
      <section className="cgn-ai-stats">
        {statsCards.map(({ label, value, description, icon: Icon, color, filter }) => (
          <button
            key={label}
            type="button"
            className={`cgn-ai-stat ${color} ${filters.accountStatus === filter ? "selected" : ""}`}
            onClick={() => changeAccountFilter(filter)}
            aria-pressed={filters.accountStatus === filter}
          >
            <div className="cgn-ai-stat-top">
              <span>{label}</span>

              <div className="cgn-ai-stat-icon">
                <Icon size={21} />
              </div>
            </div>

            <strong>{statsLoading ? "..." : statsError ? "—" : value.toLocaleString("vi-VN")}</strong>
            <small>{description}</small>
          </button>
        ))}
      </section>

      {statsError && <Alert>{statsError}</Alert>}
      <Alert type="success">{notice}</Alert>
      <Alert>{error}</Alert>

      {/* MAIN LIST */}
      <section className="cgn-ai-list-panel">

        <div className="cgn-ai-list-heading">
          <div className="cgn-ai-list-title">
            <span className="cgn-ai-section-icon"><Users size={21} /></span>

            <div>
              <h2>Danh sách giảng viên</h2>
              <p>Tìm kiếm, xem hồ sơ và quản lý tài khoản giảng viên.</p>
            </div>
          </div>

          <div className="cgn-ai-list-tools">
            <span className="cgn-ai-total">
              {loading || error ? "—" : pagination?.total ?? items.length} giảng viên
            </span>

            <button type="button" className="cgn-ai-icon-button" title="Làm mới" aria-label="Làm mới" disabled={loading} onClick={reload}>
              <RefreshCw size={17} className={loading ? "cgn-ai-spin" : ""} />
            </button>
          </div>
        </div>

        {/* FILTERS */}
        <form className="cgn-ai-filters" onSubmit={handleSearch}>
          <div className="cgn-ai-search">
            <Search size={17} />

            <input
              type="text"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="Tìm theo họ tên hoặc email..."
              aria-label="Tìm kiếm giảng viên"
            />

            {keyword && (
              <button type="button" aria-label="Xóa từ khóa" onClick={() => {
                setKeyword("");
                setFilters((previous) => ({ ...previous, keyword: "", page: 1 }));
              }}>
                <X size={15} />
              </button>
            )}
          </div>

          <select value={filters.accountStatus} aria-label="Lọc trạng thái tài khoản" onChange={(event) => changeAccountFilter(event.target.value)}>
            <option value="">Tất cả trạng thái</option>
            <option value="active">Đang hoạt động</option>
            <option value="locked">Đã khóa</option>
          </select>

          <select value={`${filters.sortBy}:${filters.sortOrder}`} aria-label="Sắp xếp" onChange={(event) => changeSort(event.target.value)}>
            <option value="createdAt:desc">Mới nhất</option>
            <option value="createdAt:asc">Cũ nhất</option>
            <option value="fullName:asc">Tên A – Z</option>
            <option value="fullName:desc">Tên Z – A</option>
          </select>

          <button type="submit" className="cgn-ai-primary">
            <Search size={15} /> Tìm kiếm
          </button>

          {hasFilters && (
            <button type="button" className="cgn-ai-secondary" onClick={resetFilters}>
              <RotateCcw size={15} /> Đặt lại
            </button>
          )}
        </form>

        {/* TABLE */}
        {loading ? (
          <div className="cgn-ai-empty">
            <RefreshCw size={30} className="cgn-ai-spin" />
            <h3>Đang tải danh sách giảng viên...</h3>
            <p>Hệ thống đang lấy thông tin tài khoản.</p>
          </div>
        ) : error ? (
          <div className="cgn-ai-empty">
            <RefreshCw size={30} />
            <h3>Không thể tải dữ liệu</h3>
            <p>Vui lòng thử tải lại danh sách.</p>

            <button type="button" className="cgn-ai-secondary" onClick={reload}>
              <RefreshCw size={15} /> Thử lại
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="cgn-ai-empty">
            <span className="cgn-ai-empty-icon"><Users size={30} /></span>
            <h3>{hasFilters ? "Không tìm thấy giảng viên phù hợp" : "Chưa có giảng viên"}</h3>
            <p>{hasFilters ? "Hãy thử thay đổi từ khóa hoặc bộ lọc." : "Giảng viên sẽ xuất hiện sau khi đăng ký tài khoản."}</p>

            {hasFilters && (
              <button type="button" className="cgn-ai-secondary" onClick={resetFilters}>
                <RotateCcw size={15} /> Đặt lại bộ lọc
              </button>
            )}
          </div>
        ) : (
          <div className="cgn-ai-table-wrap">
            <table className="cgn-ai-table">
              <thead>
                <tr>
                  <th>STT</th>
                  <th>Giảng viên</th>
                  <th>Chuyên môn</th>
                  <th>Kinh nghiệm</th>
                  <th>Ngày đăng ký</th>
                  <th>Tài khoản</th>
                  <th>Thao tác</th>
                </tr>
              </thead>

              <tbody>
                {items.map((item, index) => {
                  const expertise = item.profile?.expertise || [];

                  return (
                    <tr key={item._id}>
                      <td className="cgn-ai-index">
                        {(filters.page - 1) * PAGE_SIZE + index + 1}
                      </td>

                      <td>
                        <div className="cgn-ai-person">
                          <InstructorAvatar item={item} />

                          <div className="cgn-ai-person-info">
                            <strong>{item.fullName || "Chưa cập nhật"}</strong>
                            <small>{item.email}</small>
                          </div>
                        </div>
                      </td>

                      <td>
                        {expertise.length > 0 ? (
                          <div className="cgn-ai-expertise">
                            {expertise.slice(0, 2).map((value, tagIndex) => (
                              <span key={`${value}-${tagIndex}`}>{value}</span>
                            ))}

                            {expertise.length > 2 && (
                              <span className="cgn-ai-more" title={expertise.slice(2).join(", ")}>
                                +{expertise.length - 2}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="cgn-ai-muted">Chưa cập nhật</span>
                        )}
                      </td>

                      <td>{getExperienceText(item.profile)}</td>

                      <td className="cgn-ai-date">{formatDate(item.createdAt)}</td>

                      <td><AccountStatus status={item.accountStatus} /></td>

                      <td>
                        <button type="button" className="cgn-ai-detail-button" onClick={() => openDetail(item)}>
                          <Eye size={15} /> Chi tiết
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* PAGINATION */}
        {!loading && !error && items.length > 0 && (
          <div className="cgn-ai-footer">
            <p>
              Hiển thị {(filters.page - 1) * PAGE_SIZE + 1} – {(filters.page - 1) * PAGE_SIZE + items.length} trong tổng số {pagination?.total ?? items.length} giảng viên
            </p>

            <Pagination pagination={pagination} onChange={(page) => setFilters((previous) => ({ ...previous, page }))} />
          </div>
        )}
      </section>

      {/* DETAIL PANEL */}
      {selected && (
        <div className="cgn-ai-overlay" onMouseDown={(event) => {
          if (event.target === event.currentTarget) closeDetail();
        }}>
          <aside className="cgn-ai-panel" role="dialog" aria-modal="true" aria-labelledby="cgn-ai-panel-title">

            <header className="cgn-ai-panel-header">
              <div>
                <span className="cgn-ai-eyebrow">
                  <UserRound size={14} /> QUẢN LÝ GIẢNG VIÊN
                </span>

                <h2 id="cgn-ai-panel-title">Hồ sơ giảng viên</h2>
              </div>

              <button ref={closeButtonRef} type="button" className="cgn-ai-icon-button" disabled={busy} aria-label="Đóng hồ sơ" onClick={closeDetail}>
                <X size={21} />
              </button>
            </header>

            <div className="cgn-ai-panel-body">
              <div className="cgn-ai-profile">
                <InstructorAvatar item={selected} large />

                <div className="cgn-ai-profile-info">
                  <h3>{selected.fullName}</h3>
                  <p>{selected.email}</p>
                  <AccountStatus status={selected.accountStatus} />
                </div>
              </div>

              <Alert>{detailError}</Alert>
              <Alert type="success">{detailNotice}</Alert>

              {detailLoading ? (
                <div className="cgn-ai-empty">
                  <RefreshCw size={25} className="cgn-ai-spin" />
                  <p>Đang tải hồ sơ giảng viên...</p>
                </div>
              ) : !detailReady ? (
                <div className="cgn-ai-empty">
                  <h3>Không thể tải hồ sơ</h3>

                  <button type="button" className="cgn-ai-secondary" onClick={() => openDetail(selected)}>
                    <RefreshCw size={15} /> Thử lại
                  </button>
                </div>
              ) : (
                <>
                  {/* GENERAL INFORMATION */}
                  <form className="cgn-ai-edit-form" onSubmit={saveProfile}>
                    <div className="cgn-ai-panel-section-heading">
                      <span className="cgn-ai-section-icon"><UserRound size={19} /></span>

                      <div>
                        <h3>Thông tin cá nhân</h3>
                        <p>Thông tin tài khoản và liên hệ của giảng viên.</p>
                      </div>
                    </div>

                    <fieldset disabled={busy} className="cgn-ai-fieldset">
                      <div className="cgn-ai-form-grid">
                        <label>
                          <span>Họ và tên <b>*</b></span>
                          <input required maxLength={120} value={form.fullName} onChange={(event) => updateField("fullName", event.target.value)} />
                        </label>

                        <label>
                          <span>Email <b>*</b></span>
                          <input required type="email" maxLength={254} value={form.email} onChange={(event) => updateField("email", event.target.value)} />
                        </label>

                        <label>
                          <span>Số điện thoại</span>
                          <input type="tel" maxLength={16} value={form.phone} placeholder="Nhập số điện thoại" onChange={(event) => updateField("phone", event.target.value)} />
                        </label>

                        <label>
                          <span>Ngày đăng ký</span>
                          <input readOnly value={formatDate(selected.createdAt)} />
                        </label>

                        <label className="full">
                          <span>URL ảnh đại diện</span>
                          <input maxLength={2048} value={form.avatarUrl} placeholder="https://..." onChange={(event) => updateField("avatarUrl", event.target.value)} />
                        </label>
                      </div>

                      {/* PROFESSIONAL INFORMATION */}
                      <div className="cgn-ai-panel-section-heading">
                        <span className="cgn-ai-section-icon"><GraduationCap size={20} /></span>

                        <div>
                          <h3>Thông tin chuyên môn</h3>
                          <p>Kinh nghiệm, lĩnh vực giảng dạy và giới thiệu bản thân.</p>
                        </div>
                      </div>

                      <div className="cgn-ai-form-grid">
                        <label>
                          <span>Mức kinh nghiệm</span>

                          <select value={form.experienceLabel} onChange={(event) => updateField("experienceLabel", event.target.value)}>
                            {!EXPERIENCE_OPTIONS.includes(form.experienceLabel) && (
                              <option value={form.experienceLabel}>{form.experienceLabel}</option>
                            )}

                            {EXPERIENCE_OPTIONS.map((value) => (
                              <option key={value} value={value}>{value || "Chưa cập nhật"}</option>
                            ))}
                          </select>
                        </label>

                        <label>
                          <span>Số năm kinh nghiệm</span>
                          <input type="number" min="0" max="80" step="any" value={form.experienceYears} onChange={(event) => updateField("experienceYears", event.target.value)} />
                        </label>

                        <label className="full">
                          <span>Chuyên môn</span>
                          <input value={form.expertise} placeholder="Node.js, ReactJS, MongoDB..." onChange={(event) => updateField("expertise", event.target.value)} />
                          <small>Phân cách các lĩnh vực chuyên môn bằng dấu phẩy.</small>
                        </label>

                        <label className="full">
                          <span>Khóa học dự kiến</span>
                          <input maxLength={180} value={form.proposedCourse} placeholder="Tên khóa học dự kiến giảng dạy" onChange={(event) => updateField("proposedCourse", event.target.value)} />
                        </label>

                        <label className="full">
                          <span>Portfolio URL</span>
                          <input value={form.portfolioUrl} placeholder="https://..." onChange={(event) => updateField("portfolioUrl", event.target.value)} />
                        </label>

                        <label className="full">
                          <span>Giới thiệu bản thân</span>
                          <textarea rows={5} maxLength={5000} value={form.biography} placeholder="Giới thiệu về giảng viên..." onChange={(event) => updateField("biography", event.target.value)} />
                          <small>{form.biography.length.toLocaleString("vi-VN")}/5.000 ký tự</small>
                        </label>
                      </div>
                    </fieldset>

                    <div className="cgn-ai-form-actions">
                      <button type="button" className="cgn-ai-secondary" disabled={busy} onClick={closeDetail}>
                        Đóng
                      </button>

                      <button type="submit" className="cgn-ai-primary" disabled={busy}>
                        {saving ? <RefreshCw size={16} className="cgn-ai-spin" /> : <Save size={16} />}
                        {saving ? "Đang lưu..." : "Lưu thay đổi"}
                      </button>
                    </div>
                  </form>

                  {/* ACCOUNT MANAGEMENT */}
                  <section className="cgn-ai-account-panel">
                    <div className="cgn-ai-panel-section-heading">
                      <span className="cgn-ai-section-icon"><ShieldCheck size={20} /></span>

                      <div>
                        <h3>Quản lý tài khoản</h3>
                        <p>Kiểm soát quyền truy cập của giảng viên.</p>
                      </div>
                    </div>

                    <div className="cgn-ai-account-status">
                      <span>Trạng thái hiện tại</span>
                      <AccountStatus status={selected.accountStatus} />
                    </div>

                    <p>
                      {selected.accountStatus === "locked"
                        ? "Tài khoản này đang bị khóa. Bạn có thể mở khóa để giảng viên đăng nhập trở lại."
                        : "Khi khóa tài khoản, giảng viên sẽ không thể đăng nhập và các refresh token đang hoạt động sẽ được thu hồi."}
                    </p>

                    <button
                      type="button"
                      className={selected.accountStatus === "locked" ? "cgn-ai-unlock" : "cgn-ai-lock"}
                      disabled={busy || !["active", "locked"].includes(selected.accountStatus)}
                      onClick={toggleAccount}
                    >
                      {statusUpdating ? (
                        <RefreshCw size={16} className="cgn-ai-spin" />
                      ) : selected.accountStatus === "locked" ? (
                        <Unlock size={16} />
                      ) : (
                        <Lock size={16} />
                      )}

                      {statusUpdating ? "Đang xử lý..." : selected.accountStatus === "locked" ? "Mở khóa tài khoản" : "Khóa tài khoản"}
                    </button>
                  </section>
                </>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}