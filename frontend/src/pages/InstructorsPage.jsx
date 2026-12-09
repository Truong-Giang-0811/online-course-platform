
import { useCallback, useEffect, useState } from "react";
import { getErrorMessage } from "../api/client";
import { instructorApi } from "../api/services";
import Alert from "../components/Alert";
import Pagination from "../components/Pagination";

import "./AdminWorkspace.css";
import "./InstructorsPage.css";

// ============================================================
// CONSTANTS
// ============================================================

const emptyForm = {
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

const accountLabels = {
  active: "Hoạt động",
  locked: "Đã khóa",
};

const statusClass = {
  active: "status-approved",
  locked: "status-rejected",
};

const experienceOptions = [
  { value: "", label: "Chưa cập nhật" },
  { value: "Dưới 1 năm", label: "Dưới 1 năm" },
  { value: "1 - 3 năm", label: "1 - 3 năm" },
  { value: "3 - 5 năm", label: "3 - 5 năm" },
  { value: "Trên 5 năm", label: "Trên 5 năm" },
];

// ============================================================
// HELPERS
// ============================================================

const toForm = (item) => ({
  fullName: item.fullName || "",
  email: item.email || "",
  avatarUrl: item.avatarUrl || "",

  phone: item.profile?.phone || "",

  expertise: (
    item.profile?.expertise || []
  ).join(", "),

  experienceYears:
    item.profile?.experienceYears ?? 0,

  experienceLabel:
    item.profile?.experienceLabel || "",

  proposedCourse:
    item.profile?.proposedCourse || "",

  biography:
    item.profile?.biography || "",

  portfolioUrl:
    item.profile?.portfolioUrl || "",
});

const getExperienceText = (profile) => {
  if (!profile) return "Chưa cập nhật";

  if (profile.experienceLabel) {
    return profile.experienceLabel;
  }

  if (
    profile.experienceYears !== undefined &&
    profile.experienceYears !== null
  ) {
    return `${profile.experienceYears} năm`;
  }

  return "Chưa cập nhật";
};

// ============================================================
// MAIN COMPONENT
// ============================================================

export default function InstructorsPage() {
  // Bộ lọc danh sách
  const [filters, setFilters] = useState({
    keyword: "",
    accountStatus: "",
    sortBy: "createdAt",
    sortOrder: "desc",
    page: 1,
  });

  const [keyword, setKeyword] = useState("");

  // Dữ liệu
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);

  const [stats, setStats] = useState({
    total: 0,
    active: 0,
    locked: 0,
  });

  // Chi tiết giảng viên
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState(emptyForm);

  // Trạng thái xử lý
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusUpdating, setStatusUpdating] = useState(false);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const reload = useCallback(() => {
    setReloadKey((value) => value + 1);
  }, []);

  // ==========================================================
  // LOAD INSTRUCTORS & STATS
  // ==========================================================

  useEffect(() => {
    let cancelled = false;

    const loadData = async () => {
      setLoading(true);
      setError("");

      try {
        const [listResult, statsResult] =
          await Promise.all([
            instructorApi.list({
              ...filters,
              limit: 10,
            }),
            instructorApi.stats(),
          ]);

        if (cancelled) return;

        setItems(listResult.data || []);

        setPagination(
          listResult.pagination || null
        );

        setStats(
          statsResult.data || {
            total: 0,
            active: 0,
            locked: 0,
          }
        );
      } catch (err) {
        if (!cancelled) {
          setError(
            getErrorMessage(
              err,
              "Không thể tải danh sách giảng viên."
            )
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadData();

    return () => {
      cancelled = true;
    };
  }, [filters, reloadKey]);

  // ==========================================================
  // OPEN DETAIL
  // ==========================================================

  const openDetail = async (item) => {
    setSelected(item);
    setForm(toForm(item));

    setError("");
    setNotice("");

    try {
      const result = await instructorApi.get(item._id);

      setSelected(result.data);
      setForm(toForm(result.data));
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          "Không thể tải chi tiết giảng viên."
        )
      );
    }
  };

  const closeDetail = () => {
    if (saving || statusUpdating) return;

    setSelected(null);
    setForm(emptyForm);
    setError("");
  };

  // ==========================================================
  // UPDATE FORM FIELD
  // ==========================================================

  const updateField = (field, value) => {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  // ==========================================================
  // SAVE INSTRUCTOR PROFILE
  // ==========================================================

  const saveProfile = async (event) => {
    event.preventDefault();

    if (!selected || saving) return;

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const payload = {
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        avatarUrl: form.avatarUrl.trim(),

        phone: form.phone.trim(),

        expertise: form.expertise
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean),

        experienceYears:
          Number(form.experienceYears),

        experienceLabel:
          form.experienceLabel,

        proposedCourse:
          form.proposedCourse.trim(),

        biography:
          form.biography.trim(),

        portfolioUrl:
          form.portfolioUrl.trim(),
      };

      const result = await instructorApi.update(
        selected._id,
        payload
      );

      setSelected(result.data);
      setForm(toForm(result.data));

      setNotice(
        result.message ||
          "Cập nhật hồ sơ giảng viên thành công."
      );

      reload();
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          "Cập nhật hồ sơ giảng viên thất bại."
        )
      );
    } finally {
      setSaving(false);
    }
  };

  // ==========================================================
  // LOCK / UNLOCK INSTRUCTOR
  // ==========================================================

  const toggleAccount = async () => {
    if (!selected || statusUpdating) return;

    const nextStatus =
      selected.accountStatus === "locked"
        ? "active"
        : "locked";

    const actionLabel =
      nextStatus === "locked"
        ? "khóa"
        : "mở khóa";

    const confirmed = window.confirm(
      `Bạn có chắc muốn ${actionLabel} tài khoản ${selected.fullName}?`
    );

    if (!confirmed) return;

    setStatusUpdating(true);
    setError("");
    setNotice("");

    try {
      const result =
        await instructorApi.setAccountStatus(
          selected._id,
          nextStatus
        );

      setSelected(result.data);
      setForm(toForm(result.data));

      setNotice(
        result.message ||
          "Cập nhật trạng thái tài khoản thành công."
      );

      reload();
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          "Không thể cập nhật trạng thái tài khoản."
        )
      );
    } finally {
      setStatusUpdating(false);
    }
  };

  // ==========================================================
  // FILTERS
  // ==========================================================

  const submitSearch = (event) => {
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

  const changePage = (page) => {
    setFilters((previous) => ({
      ...previous,
      page,
    }));
  };

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <div className="stack admin-workspace admin-instructors-page">
      {/* ================= HEADING ================= */}
      <section className="admin-page-heading">
        <div>
          <span className="admin-eyebrow">
            ADMINISTRATION · PEOPLE
          </span>

          <h1>Quản lý giảng viên</h1>

          <p>
            Theo dõi thông tin chuyên môn, quản lý
            hồ sơ và kiểm soát trạng thái tài khoản
            giảng viên trên CGNdemy.
          </p>
        </div>

        <div className="admin-heading-mark">
          ♙
        </div>
      </section>

      {/* ================= STATISTICS ================= */}
      <section className="instructor-stats-grid">
        <article className="instructor-stat">
          <span>Tổng giảng viên</span>
          <strong>{stats.total}</strong>
        </article>

        <article className="instructor-stat">
          <span>Đang hoạt động</span>
          <strong>{stats.active}</strong>
        </article>

        <article className="instructor-stat">
          <span>Tài khoản đã khóa</span>
          <strong>{stats.locked}</strong>
        </article>
      </section>

      {/* ================= FILTERS ================= */}
      <section className="admin-list-section">
        <div className="admin-list-heading">
          <div>
            <h2>Danh sách giảng viên</h2>
            <p>
              Tìm kiếm, xem hồ sơ và quản lý
              tài khoản giảng viên.
            </p>
          </div>
        </div>

        <form
          className="filters admin-filter-bar"
          onSubmit={submitSearch}
        >
          <input
            type="search"
            value={keyword}
            onChange={(event) =>
              setKeyword(event.target.value)
            }
            placeholder="Tìm theo họ tên hoặc email..."
            aria-label="Tìm kiếm giảng viên"
          />

          <select
            aria-label="Lọc trạng thái tài khoản"
            value={filters.accountStatus}
            onChange={(event) =>
              changeAccountFilter(event.target.value)
            }
          >
            <option value="">
              Tất cả tài khoản
            </option>

            <option value="active">
              Đang hoạt động
            </option>

            <option value="locked">
              Đã khóa
            </option>
          </select>

          <select
            aria-label="Sắp xếp"
            value={`${filters.sortBy}:${filters.sortOrder}`}
            onChange={(event) =>
              changeSort(event.target.value)
            }
          >
            <option value="createdAt:desc">
              Đăng ký mới nhất
            </option>

            <option value="createdAt:asc">
              Đăng ký cũ nhất
            </option>

            <option value="fullName:asc">
              Tên A → Z
            </option>

            <option value="fullName:desc">
              Tên Z → A
            </option>
          </select>

          <button
            className="btn"
            type="submit"
          >
            Tìm kiếm
          </button>
        </form>
      </section>

      {/* ================= ALERTS ================= */}
      <Alert type="success">{notice}</Alert>
      <Alert>{error}</Alert>

      {/* ================= LIST ================= */}
      {loading ? (
        <p className="muted">
          Đang tải danh sách giảng viên...
        </p>
      ) : items.length === 0 ? (
        <div className="instructor-empty">
          <strong>
            Chưa có giảng viên phù hợp
          </strong>

          <span>
            Thử thay đổi từ khóa hoặc bộ lọc.
          </span>
        </div>
      ) : (
        <div className="table-wrap admin-table-wrap">
          <table className="table instructor-table">
            <thead>
              <tr>
                <th>GIẢNG VIÊN</th>
                <th>CHUYÊN MÔN</th>
                <th>KINH NGHIỆM</th>
                <th>KHÓA HỌC DỰ KIẾN</th>
                <th>TÀI KHOẢN</th>
                <th>THAO TÁC</th>
              </tr>
            </thead>

            <tbody>
              {items.map((item) => (
                <tr key={item._id}>
                  {/* GIẢNG VIÊN */}
                  <td>
                    <div className="instructor-person">
                      {item.avatarUrl ? (
                        <img
                          src={item.avatarUrl}
                          alt=""
                        />
                      ) : (
                        <span className="instructor-avatar-fallback">
                          {(item.fullName || "G")
                            .charAt(0)
                            .toUpperCase()}
                        </span>
                      )}

                      <div>
                        <strong>
                          {item.fullName}
                        </strong>

                        <small>
                          {item.email}
                        </small>
                      </div>
                    </div>
                  </td>

                  {/* CHUYÊN MÔN */}
                  <td>
                    <div className="instructor-expertise">
                      {item.profile?.expertise?.length ? (
                        item.profile.expertise
                          .slice(0, 2)
                          .map((tag) => (
                            <span key={tag}>
                              {tag}
                            </span>
                          ))
                      ) : (
                        <small>
                          Chưa cập nhật
                        </small>
                      )}
                    </div>
                  </td>

                  {/* KINH NGHIỆM */}
                  <td>
                    {getExperienceText(
                      item.profile
                    )}
                  </td>

                  {/* KHÓA HỌC DỰ KIẾN */}
                  <td>
                    {item.profile?.proposedCourse ||
                      "Chưa cập nhật"}
                  </td>

                  {/* TRẠNG THÁI TÀI KHOẢN */}
                  <td>
                    <span
                      className={`instructor-status ${
                        statusClass[
                          item.accountStatus
                        ] || ""
                      }`}
                    >
                      {accountLabels[
                        item.accountStatus
                      ] || "Không xác định"}
                    </span>
                  </td>

                  {/* ACTION */}
                  <td>
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() =>
                        openDetail(item)
                      }
                    >
                      Chi tiết
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ================= PAGINATION ================= */}
      <Pagination
        pagination={pagination}
        onChange={changePage}
      />

      {/* ================= DETAIL PANEL ================= */}
      {selected && (
        <div
          className="instructor-overlay"
          onMouseDown={(event) => {
            if (
              event.target === event.currentTarget
            ) {
              closeDetail();
            }
          }}
        >
          <aside
            className="instructor-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Chi tiết giảng viên"
          >
            {/* PANEL HEADER */}
            <header className="instructor-panel-header">
              <div>
                <span className="admin-eyebrow">
                  INSTRUCTOR MANAGEMENT
                </span>

                <h2>Hồ sơ giảng viên</h2>
              </div>

              <button
                type="button"
                className="btn btn-sm"
                onClick={closeDetail}
                aria-label="Đóng"
                disabled={saving || statusUpdating}
              >
                ×
              </button>
            </header>

            {/* INSTRUCTOR INFORMATION */}
            <div className="instructor-profile-heading">
              {selected.avatarUrl ? (
                <img
                  src={selected.avatarUrl}
                  alt=""
                />
              ) : (
                <span className="instructor-avatar-fallback large">
                  {(selected.fullName || "G")
                    .charAt(0)
                    .toUpperCase()}
                </span>
              )}

              <div>
                <strong>
                  {selected.fullName}
                </strong>

                <small>
                  {selected.email}
                </small>

                <div className="instructor-profile-badges">
                  <span
                    className={`instructor-status ${
                      statusClass[
                        selected.accountStatus
                      ] || ""
                    }`}
                  >
                    {accountLabels[
                      selected.accountStatus
                    ] || "Không xác định"}
                  </span>
                </div>
              </div>
            </div>

            {/* ================= EDIT FORM ================= */}
            <form
              className="instructor-edit-form"
              onSubmit={saveProfile}
            >
              <h3>
                Thông tin cá nhân và chuyên môn
              </h3>

              <div className="instructor-form-grid">
                {/* HỌ TÊN */}
                <label>
                  Họ và tên
                  <input
                    required
                    maxLength={120}
                    value={form.fullName}
                    onChange={(event) =>
                      updateField(
                        "fullName",
                        event.target.value
                      )
                    }
                  />
                </label>

                {/* EMAIL */}
                <label>
                  Email
                  <input
                    required
                    type="email"
                    maxLength={254}
                    value={form.email}
                    onChange={(event) =>
                      updateField(
                        "email",
                        event.target.value
                      )
                    }
                  />
                </label>

                {/* SỐ ĐIỆN THOẠI */}
                <label>
                  Số điện thoại
                  <input
                    type="tel"
                    maxLength={16}
                    value={form.phone}
                    onChange={(event) =>
                      updateField(
                        "phone",
                        event.target.value
                      )
                    }
                    placeholder="Nhập số điện thoại"
                  />
                </label>

                {/* MỨC KINH NGHIỆM */}
                <label>
                  Mức kinh nghiệm
                  <select
                    value={form.experienceLabel}
                    onChange={(event) =>
                      updateField(
                        "experienceLabel",
                        event.target.value
                      )
                    }
                  >
                    {experienceOptions.map(
                      (option) => (
                        <option
                          key={option.value}
                          value={option.value}
                        >
                          {option.label}
                        </option>
                      )
                    )}
                  </select>
                </label>

                {/* ẢNH ĐẠI DIỆN */}
                <label className="full">
                  URL ảnh đại diện
                  <input
                    value={form.avatarUrl}
                    onChange={(event) =>
                      updateField(
                        "avatarUrl",
                        event.target.value
                      )
                    }
                    placeholder="https://..."
                  />
                </label>

                {/* CHUYÊN MÔN */}
                <label>
                  Chuyên môn
                  <input
                    value={form.expertise}
                    onChange={(event) =>
                      updateField(
                        "expertise",
                        event.target.value
                      )
                    }
                    placeholder="Node.js, React, UX..."
                  />
                </label>

                {/* SỐ NĂM KINH NGHIỆM */}
                <label>
                  Số năm kinh nghiệm
                  <input
                    type="number"
                    min="0"
                    max="80"
                    value={form.experienceYears}
                    onChange={(event) =>
                      updateField(
                        "experienceYears",
                        event.target.value
                      )
                    }
                  />
                </label>

                {/* KHÓA HỌC DỰ KIẾN */}
                <label className="full">
                  Khóa học dự kiến
                  <input
                    maxLength={180}
                    value={form.proposedCourse}
                    onChange={(event) =>
                      updateField(
                        "proposedCourse",
                        event.target.value
                      )
                    }
                    placeholder="Ví dụ: Lập trình Node.js từ cơ bản"
                  />
                </label>

                {/* PORTFOLIO */}
                <label className="full">
                  Portfolio URL
                  <input
                    value={form.portfolioUrl}
                    onChange={(event) =>
                      updateField(
                        "portfolioUrl",
                        event.target.value
                      )
                    }
                    placeholder="https://..."
                  />
                </label>

                {/* GIỚI THIỆU */}
                <label className="full">
                  Giới thiệu bản thân
                  <textarea
                    rows={5}
                    maxLength={5000}
                    value={form.biography}
                    onChange={(event) =>
                      updateField(
                        "biography",
                        event.target.value
                      )
                    }
                    placeholder="Giới thiệu về giảng viên..."
                  />
                </label>
              </div>

              <button
                type="submit"
                className="btn btn-primary"
                disabled={saving || statusUpdating}
              >
                {saving
                  ? "Đang lưu..."
                  : "Lưu thay đổi"}
              </button>
            </form>

            {/* ================= ACCOUNT STATUS ================= */}
            <section className="instructor-review-box">
              <h3>
                Trạng thái tài khoản
              </h3>

              <p>
                Admin có thể khóa hoặc mở khóa
                tài khoản giảng viên. Tài khoản bị
                khóa sẽ không thể đăng nhập; các
                refresh token đang hoạt động cũng
                được thu hồi.
              </p>

              <button
                type="button"
                className={`btn ${
                  selected.accountStatus === "locked"
                    ? "btn-primary"
                    : "btn-danger"
                }`}
                disabled={saving || statusUpdating}
                onClick={toggleAccount}
              >
                {statusUpdating
                  ? "Đang xử lý..."
                  : selected.accountStatus === "locked"
                    ? "Mở khóa tài khoản"
                    : "Khóa tài khoản"}
              </button>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}
