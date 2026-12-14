import { useEffect, useRef, useState } from "react";
import { Tags, Tag, Plus, Search, Pencil, Trash2, RefreshCw, CheckCircle2, Ban, X, Save, ListFilter, RotateCcw } from "lucide-react";
import { getErrorMessage } from "../api/client";
import { tagApi } from "../api/services";
import Alert from "../components/Alert";
import Pagination from "../components/Pagination";
import "./AdminTagsPage.css";

const EMPTY_FORM = { name: "" };

const INITIAL_FILTERS = {
  keyword: "",
  isActive: "",
  sortBy: "createdAt",
  sortOrder: "desc",
  page: 1,
};

const PAGE_SIZE = 10;

export default function TagsPage() {
  const [tags, setTags] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [keywordInput, setKeywordInput] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const formRef = useRef(null);
  const nameInputRef = useRef(null);

  // LOAD TAGS
  useEffect(() => {
    let ignore = false;

    setLoading(true);
    setError("");

    const params = { ...filters, limit: PAGE_SIZE };

    if (!params.keyword) delete params.keyword;
    if (params.isActive === "") delete params.isActive;

    tagApi.list(params)
      .then((res) => {
        if (ignore) return;

        const totalPages = Math.max(1, res.pagination?.totalPages || 1);

        if (filters.page > totalPages) {
          setFilters((prev) => ({ ...prev, page: totalPages }));
          return;
        }

        setTags(res.data || []);
        setPagination(res.pagination);
      })
      .catch((err) => {
        if (!ignore) setError(getErrorMessage(err));
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [filters, reloadKey]);

  // FOCUS FORM
  useEffect(() => {
    if (!formOpen) return;

    formRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
    });

    nameInputRef.current?.focus({ preventScroll: true });
  }, [formOpen, editingId]);

  const reload = () => setReloadKey((prev) => prev + 1);

  // CREATE FORM
  const openCreateForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError("");
    setNotice("");
    setFormOpen(true);
  };

  // EDIT FORM
  const openEditForm = (tag) => {
    setEditingId(tag._id);
    setForm({ name: tag.name });
    setFormError("");
    setNotice("");
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError("");
  };

  // CREATE / UPDATE
  const handleSubmit = async (event) => {
    event.preventDefault();

    if (saving || busyId) return;

    const name = form.name.trim();

    if (!name) {
      setFormError("Vui lòng nhập tên thẻ khóa học.");
      return;
    }

    if (name.length > 60) {
      setFormError("Tên thẻ không được vượt quá 60 ký tự.");
      return;
    }

    setSaving(true);
    setFormError("");
    setNotice("");

    try {
      const payload = { name };

      const result = editingId
        ? await tagApi.update(editingId, payload)
        : await tagApi.create(payload);

      setNotice(result.message || "Lưu thẻ khóa học thành công.");

      closeForm();
      reload();
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  // SEARCH
  const handleSearch = (event) => {
    event.preventDefault();

    setFilters((prev) => ({
      ...prev,
      keyword: keywordInput.trim(),
      page: 1,
    }));
  };

  const handleResetFilters = () => {
    setKeywordInput("");
    setFilters({ ...INITIAL_FILTERS });
  };

  const hasFilters = Boolean(
    filters.keyword ||
    keywordInput ||
    filters.isActive ||
    filters.sortBy !== "createdAt" ||
    filters.sortOrder !== "desc"
  );

  // ACTIVATE / DEACTIVATE
  const handleToggleStatus = async (tag) => {
    if (busyId || saving) return;

    const nextStatus = tag.isActive === false;
    const action = nextStatus ? "kích hoạt" : "ngừng hoạt động";

    if (!window.confirm(`Bạn có chắc chắn muốn ${action} thẻ "${tag.name}" không?`)) {
      return;
    }

    setBusyId(tag._id);
    setError("");
    setNotice("");

    try {
      const result = await tagApi.setStatus(tag._id, nextStatus);

      setNotice(result.message || "Cập nhật trạng thái thành công.");
      reload();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  // DELETE
  const handleDelete = async (tag) => {
    if (busyId || saving) return;

    if (!window.confirm(`Bạn có chắc chắn muốn xóa thẻ "${tag.name}" không? Hành động này không thể hoàn tác.`)) {
      return;
    }

    setBusyId(tag._id);
    setError("");
    setNotice("");

    try {
      const result = await tagApi.remove(tag._id);

      setNotice(result.message || "Xóa thẻ khóa học thành công.");

      if (editingId === tag._id) closeForm();

      reload();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const formatDate = (value) => {
    if (!value) return "—";

    const date = new Date(value);

    return Number.isNaN(date.getTime())
      ? "—"
      : date.toLocaleDateString("vi-VN");
  };

  const actionDisabled = Boolean(busyId) || saving || loading;

  return (
    <div className="cgn-admin-tags">

      {/* HEADER */}
      <section className="cgn-admin-tag-header">
        <div className="cgn-admin-tag-heading">
          <span className="cgn-admin-tag-eyebrow">
            <Tags size={15} />
            QUẢN TRỊ HỆ THỐNG
          </span>

          <h1>Quản lý thẻ khóa học</h1>

          <p>Quản lý các thẻ chủ đề giúp phân loại, tìm kiếm và khám phá khóa học dễ dàng hơn.</p>
        </div>

        <button type="button" className="cgn-admin-tag-primary" disabled={saving || Boolean(busyId)} onClick={openCreateForm}>
          <Plus size={18} />
          Thêm thẻ
        </button>
      </section>

      <Alert type="success">{notice}</Alert>
      <Alert>{error}</Alert>

      {/* CREATE / EDIT FORM */}
      {formOpen && (
        <section className="cgn-admin-tag-form-panel" ref={formRef}>
          <div className="cgn-admin-tag-section-heading">
            <span className="cgn-admin-tag-section-icon">
              {editingId ? <Pencil size={21} /> : <Tag size={21} />}
            </span>

            <div>
              <h2>{editingId ? "Chỉnh sửa thẻ khóa học" : "Thêm thẻ khóa học"}</h2>
              <p>{editingId ? "Cập nhật thông tin của thẻ hiện tại." : "Tạo thẻ chủ đề mới để giảng viên lựa chọn khi tạo khóa học."}</p>
            </div>

            <button type="button" className="cgn-admin-tag-icon-button" title="Đóng biểu mẫu" aria-label="Đóng biểu mẫu" disabled={saving} onClick={closeForm}>
              <X size={19} />
            </button>
          </div>

          <Alert>{formError}</Alert>

          <form className="cgn-admin-tag-form" onSubmit={handleSubmit}>
            <label className="cgn-admin-tag-field">
              <span>Tên thẻ <b>*</b></span>

              <input
                ref={nameInputRef}
                value={form.name}
                maxLength={60}
                disabled={saving}
                placeholder="Ví dụ: JavaScript, ReactJS, Node.js..."
                onChange={(event) => setForm({ name: event.target.value })}
              />

              <small>{form.name.length}/60 ký tự</small>
            </label>

            <div className="cgn-admin-tag-form-hint">
              <Tag size={17} />
              <span>Slug được hệ thống tự động tạo từ tên thẻ. Một khóa học có thể sử dụng nhiều thẻ khác nhau.</span>
            </div>

            <div className="cgn-admin-tag-form-actions">
              <button type="button" className="cgn-admin-tag-secondary" disabled={saving} onClick={closeForm}>
                <X size={16} />
                Hủy
              </button>

              <button type="submit" className="cgn-admin-tag-primary" disabled={saving}>
                <Save size={16} />
                {saving ? "Đang lưu..." : editingId ? "Lưu thay đổi" : "Thêm thẻ"}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* TAG LIST */}
      <section className="cgn-admin-tag-list-panel">

        <div className="cgn-admin-tag-list-heading">
          <div className="cgn-admin-tag-list-title">
            <span className="cgn-admin-tag-section-icon">
              <Tags size={21} />
            </span>

            <div>
              <h2>Danh sách thẻ khóa học</h2>
              <p>Quản lý và cập nhật các thẻ trong hệ thống.</p>
            </div>
          </div>

          <div className="cgn-admin-tag-list-tools">
            <span className="cgn-admin-tag-total">
              {pagination?.total ?? tags.length} thẻ
            </span>

            <button type="button" className="cgn-admin-tag-icon-button" title="Làm mới" aria-label="Làm mới danh sách" disabled={actionDisabled} onClick={reload}>
              <RefreshCw size={17} className={loading ? "cgn-admin-tag-spinning" : ""} />
            </button>
          </div>
        </div>

        {/* FILTERS */}
        <form className="cgn-admin-tag-filters" onSubmit={handleSearch}>
          <div className="cgn-admin-tag-search">
            <Search size={17} />

            <input
              aria-label="Tìm kiếm thẻ"
              placeholder="Tìm kiếm theo tên thẻ..."
              value={keywordInput}
              onChange={(event) => setKeywordInput(event.target.value)}
            />

            {keywordInput && (
              <button type="button" title="Xóa từ khóa" aria-label="Xóa từ khóa" onClick={() => {
                setKeywordInput("");
                setFilters((prev) => ({ ...prev, keyword: "", page: 1 }));
              }}>
                <X size={16} />
              </button>
            )}
          </div>

          <div className="cgn-admin-tag-select">
            <ListFilter size={16} />

            <select
              aria-label="Lọc trạng thái"
              value={filters.isActive}
              onChange={(event) => setFilters((prev) => ({ ...prev, isActive: event.target.value, page: 1 }))}
            >
              <option value="">Tất cả trạng thái</option>
              <option value="true">Đang hoạt động</option>
              <option value="false">Ngừng hoạt động</option>
            </select>
          </div>

          <select
            className="cgn-admin-tag-sort"
            aria-label="Sắp xếp thẻ"
            value={`${filters.sortBy}:${filters.sortOrder}`}
            onChange={(event) => {
              const [sortBy, sortOrder] = event.target.value.split(":");
              setFilters((prev) => ({ ...prev, sortBy, sortOrder, page: 1 }));
            }}
          >
            <option value="createdAt:desc">Mới nhất</option>
            <option value="createdAt:asc">Cũ nhất</option>
            <option value="name:asc">Tên A – Z</option>
            <option value="name:desc">Tên Z – A</option>
          </select>

          <button type="submit" className="cgn-admin-tag-primary">
            <Search size={16} />
            Tìm kiếm
          </button>

          {hasFilters && (
            <button type="button" className="cgn-admin-tag-secondary" title="Đặt lại bộ lọc" onClick={handleResetFilters}>
              <RotateCcw size={16} />
              Đặt lại
            </button>
          )}
        </form>

        {/* TABLE */}
        {loading ? (
          <div className="cgn-admin-tag-empty">
            <RefreshCw size={30} className="cgn-admin-tag-spinning" />
            <h3>Đang tải dữ liệu...</h3>
            <p>Hệ thống đang lấy danh sách thẻ khóa học.</p>
          </div>
        ) : error && tags.length === 0 ? (
          <div className="cgn-admin-tag-empty">
            <RefreshCw size={32} />
            <h3>Không thể tải danh sách</h3>
            <p>Vui lòng thử tải lại dữ liệu.</p>

            <button type="button" className="cgn-admin-tag-secondary" onClick={reload}>
              <RefreshCw size={16} />
              Thử lại
            </button>
          </div>
        ) : tags.length === 0 ? (
          <div className="cgn-admin-tag-empty">
            <span className="cgn-admin-tag-empty-icon">
              <Tags size={32} />
            </span>

            <h3>{hasFilters ? "Không tìm thấy thẻ phù hợp" : "Chưa có thẻ khóa học"}</h3>
            <p>{hasFilters ? "Hãy thử thay đổi từ khóa hoặc bộ lọc." : "Tạo thẻ đầu tiên để giảng viên sử dụng khi tạo khóa học."}</p>

            <button type="button" className="cgn-admin-tag-secondary" onClick={hasFilters ? handleResetFilters : openCreateForm}>
              {hasFilters ? <RotateCcw size={16} /> : <Plus size={16} />}
              {hasFilters ? "Đặt lại bộ lọc" : "Thêm thẻ mới"}
            </button>
          </div>
        ) : (
          <div className="cgn-admin-tag-table-wrap">
            <table className="cgn-admin-tag-table">
              <thead>
                <tr>
                  <th>STT</th>
                  <th>Tên thẻ</th>
                  <th>Slug</th>
                  <th>Ngày tạo</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>

              <tbody>
                {tags.map((tag, index) => {
                  const active = tag.isActive !== false;

                  return (
                    <tr key={tag._id}>
                      <td className="cgn-admin-tag-index">
                        {(filters.page - 1) * PAGE_SIZE + index + 1}
                      </td>

                      <td>
                        <div className="cgn-admin-tag-name">
                          <span className="cgn-admin-tag-name-icon">
                            <Tag size={17} />
                          </span>
                          <strong>{tag.name}</strong>
                        </div>
                      </td>

                      <td>
                        <span className="cgn-admin-tag-slug">{tag.slug || "—"}</span>
                      </td>

                      <td className="cgn-admin-tag-date">
                        {formatDate(tag.createdAt)}
                      </td>

                      <td>
                        <span className={`cgn-admin-tag-status ${active ? "is-active" : "is-inactive"}`}>
                          <span className="cgn-admin-tag-status-dot" />
                          {active ? "Hoạt động" : "Ngừng hoạt động"}
                        </span>
                      </td>

                      <td>
                        <div className="cgn-admin-tag-row-actions">
                          <button
                            type="button"
                            className="cgn-admin-tag-action edit"
                            title="Chỉnh sửa"
                            disabled={actionDisabled}
                            onClick={() => openEditForm(tag)}
                          >
                            <Pencil size={14} />
                            Sửa
                          </button>

                          <button
                            type="button"
                            className={`cgn-admin-tag-action ${active ? "deactivate" : "activate"}`}
                            title={active ? "Ngừng hoạt động" : "Kích hoạt"}
                            disabled={actionDisabled}
                            onClick={() => handleToggleStatus(tag)}
                          >
                            {active ? <Ban size={14} /> : <CheckCircle2 size={14} />}
                            {busyId === tag._id ? "Đang xử lý..." : active ? "Ngừng" : "Kích hoạt"}
                          </button>

                          <button
                            type="button"
                            className="cgn-admin-tag-action delete"
                            title="Xóa thẻ"
                            disabled={actionDisabled}
                            onClick={() => handleDelete(tag)}
                          >
                            <Trash2 size={14} />
                            Xóa
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* PAGINATION */}
        {!loading && tags.length > 0 && (
          <div className="cgn-admin-tag-footer">
            <p>
              Hiển thị {(filters.page - 1) * PAGE_SIZE + 1} – {(filters.page - 1) * PAGE_SIZE + tags.length} trong tổng số {pagination?.total ?? tags.length} thẻ
            </p>

            <Pagination
              pagination={pagination}
              onChange={(page) => setFilters((prev) => ({ ...prev, page }))}
            />
          </div>
        )}
      </section>
    </div>
  );
}