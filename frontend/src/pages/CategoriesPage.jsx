
import { useEffect, useRef, useState } from "react";
import {
  FolderOpen,
  FolderPlus,
  Search,
  Plus,
  Pencil,
  Trash2,
  RefreshCw,
  CheckCircle2,
  Ban,
  X,
  Save,
  ListFilter,
  RotateCcw,
} from "lucide-react";

import { getErrorMessage } from "../api/client";
import { categoryApi } from "../api/services";
import Alert from "../components/Alert";
import Pagination from "../components/Pagination";

import "./AdminCategoriesPage.css";

const EMPTY_FORM = {
  name: "",
  description: "",
};

const INITIAL_FILTERS = {
  keyword: "",
  isActive: "",
  sortBy: "createdAt",
  sortOrder: "desc",
  page: 1,
};

const PAGE_SIZE = 10;

export default function CategoriesPage() {
  const [categories, setCategories] = useState([]);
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

  // ============================================================
  // LOAD CATEGORIES
  // ============================================================

  useEffect(() => {
    let cancelled = false;

    const loadCategories = async () => {
      setLoading(true);
      setError("");

      try {
        const params = {
          page: filters.page,
          limit: PAGE_SIZE,
          sortBy: filters.sortBy,
          sortOrder: filters.sortOrder,
        };

        if (filters.keyword) {
          params.keyword = filters.keyword;
        }

        if (filters.isActive !== "") {
          params.isActive = filters.isActive;
        }

        const response = await categoryApi.list(params);

        if (cancelled) return;

        setCategories(
          Array.isArray(response?.data) ? response.data : []
        );

        setPagination(response?.pagination || null);
      } catch (err) {
        if (cancelled) return;

        setCategories([]);
        setPagination(null);

        setError(
          getErrorMessage(
            err,
            "Không thể tải danh sách danh mục."
          )
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadCategories();

    return () => {
      cancelled = true;
    };
  }, [filters, reloadKey]);

  // ============================================================
  // FORM HELPERS
  // ============================================================

  const closeForm = () => {
    setFormOpen(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError("");
  };

  const focusForm = () => {
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });

      nameInputRef.current?.focus({
        preventScroll: true,
      });
    });
  };

  const openCreateForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError("");
    setNotice("");
    setFormOpen(true);
    focusForm();
  };

  const openEditForm = (category) => {
    setEditingId(category._id);

    setForm({
      name: category.name || "",
      description: category.description || "",
    });

    setFormError("");
    setNotice("");
    setFormOpen(true);
    focusForm();
  };

  // ============================================================
  // CREATE / UPDATE
  // ============================================================

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (saving) return;

    const name = form.name.trim();
    const description = form.description.trim();

    if (!name) {
      setFormError("Vui lòng nhập tên danh mục.");
      nameInputRef.current?.focus();
      return;
    }

    if (name.length > 100) {
      setFormError(
        "Tên danh mục không được vượt quá 100 ký tự."
      );
      return;
    }

    if (description.length > 1000) {
      setFormError(
        "Mô tả không được vượt quá 1000 ký tự."
      );
      return;
    }

    setSaving(true);
    setFormError("");
    setError("");
    setNotice("");

    try {
      const payload = { name, description };

      const response = editingId
        ? await categoryApi.update(editingId, payload)
        : await categoryApi.create(payload);

      const wasEditing = Boolean(editingId);

      closeForm();

      setNotice(
        response?.message ||
          (wasEditing
            ? "Cập nhật danh mục thành công."
            : "Tạo danh mục thành công.")
      );

      setFilters((previous) => ({
        ...previous,
        page: 1,
      }));

      setReloadKey((value) => value + 1);
    } catch (err) {
      setFormError(
        getErrorMessage(
          err,
          "Không thể lưu thông tin danh mục."
        )
      );
    } finally {
      setSaving(false);
    }
  };

  // ============================================================
  // STATUS / DELETE
  // ============================================================

  const runAction = async (category, action, successMessage) => {
    if (busyId) return;

    setBusyId(category._id);
    setError("");
    setNotice("");

    try {
      const response = await action();

      setNotice(response?.message || successMessage);

      setReloadKey((value) => value + 1);
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          "Không thể thực hiện thao tác."
        )
      );
    } finally {
      setBusyId(null);
    }
  };

  const toggleStatus = (category) => {
    const actionText = category.isActive
      ? "ngừng hoạt động"
      : "kích hoạt";

    if (
      !window.confirm(
        `Bạn có chắc muốn ${actionText} danh mục "${category.name}"?`
      )
    ) {
      return;
    }

    runAction(
      category,
      () =>
        categoryApi.setStatus(
          category._id,
          !category.isActive
        ),
      `Đã ${actionText} danh mục.`
    );
  };

  const removeCategory = (category) => {
    if (
      !window.confirm(
        `Bạn có chắc muốn xóa danh mục "${category.name}"?\n\nDanh mục đang có khóa học sử dụng sẽ không thể xóa.`
      )
    ) {
      return;
    }

    runAction(
      category,
      () => categoryApi.remove(category._id),
      "Đã xóa danh mục."
    );
  };

  // ============================================================
  // FILTERS
  // ============================================================

  const handleSearch = (event) => {
    event.preventDefault();

    setFilters((previous) => ({
      ...previous,
      keyword: keywordInput.trim(),
      page: 1,
    }));
  };

  const changeFilter = (key, value) => {
    setFilters((previous) => ({
      ...previous,
      [key]: value,
      page: 1,
    }));
  };

  const resetFilters = () => {
    setKeywordInput("");
    setFilters({ ...INITIAL_FILTERS });
    setReloadKey((value) => value + 1);
  };

  const hasFilters = Boolean(
    filters.keyword ||
      filters.isActive ||
      filters.sortBy !== "createdAt" ||
      filters.sortOrder !== "desc"
  );

  // ============================================================
  // RENDER
  // ============================================================

  return (
    <div className="cgn-admin-categories">
      {/* HEADER */}

      <header className="cgn-admin-cat-header">
        <div className="cgn-admin-cat-heading">
          <span className="cgn-admin-cat-eyebrow">
            <FolderOpen size={15} />
            QUẢN TRỊ HỆ THỐNG
          </span>

          <h1>Quản lý danh mục</h1>

          <p>
            Tổ chức danh mục khóa học, quản lý trạng thái
            và nội dung hiển thị trên CGNdemy.
          </p>
        </div>

        <button
          type="button"
          className="cgn-admin-cat-primary"
          onClick={
            formOpen && !editingId
              ? closeForm
              : openCreateForm
          }
        >
          {formOpen && !editingId ? (
            <>
              <X size={18} />
              Đóng biểu mẫu
            </>
          ) : (
            <>
              <Plus size={18} />
              Thêm danh mục
            </>
          )}
        </button>
      </header>

      {/* NOTIFICATIONS */}

      <Alert>{error}</Alert>
      <Alert type="success">{notice}</Alert>

      {/* CREATE / EDIT FORM */}

      {formOpen && (
        <section
          className="cgn-admin-cat-form-panel"
          ref={formRef}
        >
          <div className="cgn-admin-cat-section-heading">
            <div className="cgn-admin-cat-section-icon">
              {editingId ? (
                <Pencil size={20} />
              ) : (
                <FolderPlus size={20} />
              )}
            </div>

            <div>
              <h2>
                {editingId
                  ? "Chỉnh sửa danh mục"
                  : "Tạo danh mục mới"}
              </h2>

              <p>
                {editingId
                  ? "Cập nhật tên hoặc mô tả của danh mục."
                  : "Thêm danh mục để phân loại các khóa học."}
              </p>
            </div>

            <button
              type="button"
              className="cgn-admin-cat-icon-button"
              onClick={closeForm}
              disabled={saving}
              aria-label="Đóng biểu mẫu"
              title="Đóng"
            >
              <X size={19} />
            </button>
          </div>

          <form
            onSubmit={handleSubmit}
            className="cgn-admin-cat-form"
          >
            <Alert>{formError}</Alert>

            <div className="cgn-admin-cat-form-grid">
              <label className="cgn-admin-cat-field">
                <span>
                  Tên danh mục
                  <b> *</b>
                </span>

                <input
                  ref={nameInputRef}
                  type="text"
                  required
                  maxLength={100}
                  value={form.name}
                  disabled={saving}
                  placeholder="Ví dụ: Lập trình, Kinh doanh..."
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      name: event.target.value,
                    }))
                  }
                />

                <small>
                  Tối đa 100 ký tự. Đường dẫn slug
                  được hệ thống tạo tự động.
                </small>
              </label>

              <label className="cgn-admin-cat-field">
                <span>Mô tả danh mục</span>

                <textarea
                  rows={3}
                  maxLength={1000}
                  value={form.description}
                  disabled={saving}
                  placeholder="Mô tả ngắn về nội dung danh mục..."
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      description: event.target.value,
                    }))
                  }
                />

                <small>
                  {form.description.length}/1000 ký tự
                </small>
              </label>
            </div>

            <div className="cgn-admin-cat-form-actions">
              <button
                type="submit"
                className="cgn-admin-cat-primary"
                disabled={saving}
              >
                {saving ? (
                  <RefreshCw
                    size={17}
                    className="cgn-admin-cat-spin"
                  />
                ) : (
                  <Save size={17} />
                )}

                {saving
                  ? "Đang lưu..."
                  : editingId
                    ? "Lưu thay đổi"
                    : "Thêm danh mục"}
              </button>

              <button
                type="button"
                className="cgn-admin-cat-secondary"
                onClick={closeForm}
                disabled={saving}
              >
                Hủy
              </button>
            </div>
          </form>
        </section>
      )}

      {/* LIST */}

      <section className="cgn-admin-cat-list">
        <div className="cgn-admin-cat-list-header">
          <div>
            <h2>Danh sách danh mục</h2>

            <p>
              {loading
                ? "Đang cập nhật danh sách..."
                : `${pagination?.total ?? categories.length} danh mục`}
            </p>
          </div>

          <button
            type="button"
            className="cgn-admin-cat-refresh"
            onClick={() =>
              setReloadKey((value) => value + 1)
            }
            disabled={loading}
          >
            <RefreshCw size={16} />
            Làm mới
          </button>
        </div>

        {/* FILTERS */}

        <form
          className="cgn-admin-cat-filters"
          onSubmit={handleSearch}
        >
          <div className="cgn-admin-cat-search">
            <Search size={18} />

            <input
              type="search"
              value={keywordInput}
              placeholder="Tìm theo tên hoặc mô tả..."
              aria-label="Tìm kiếm danh mục"
              onChange={(event) =>
                setKeywordInput(event.target.value)
              }
            />
          </div>

          <div className="cgn-admin-cat-select-wrap">
            <ListFilter size={16} />

            <select
              value={filters.isActive}
              aria-label="Lọc trạng thái"
              onChange={(event) =>
                changeFilter(
                  "isActive",
                  event.target.value
                )
              }
            >
              <option value="">Tất cả trạng thái</option>
              <option value="true">Đang hoạt động</option>
              <option value="false">Ngừng hoạt động</option>
            </select>
          </div>

          <select
            className="cgn-admin-cat-sort"
            value={`${filters.sortBy}:${filters.sortOrder}`}
            aria-label="Sắp xếp danh mục"
            onChange={(event) => {
              const [sortBy, sortOrder] =
                event.target.value.split(":");

              setFilters((previous) => ({
                ...previous,
                sortBy,
                sortOrder,
                page: 1,
              }));
            }}
          >
            <option value="createdAt:desc">
              Mới nhất
            </option>
            <option value="createdAt:asc">
              Cũ nhất
            </option>
            <option value="name:asc">
              Tên A → Z
            </option>
            <option value="name:desc">
              Tên Z → A
            </option>
          </select>

          <button
            type="submit"
            className="cgn-admin-cat-search-button"
          >
            Tìm kiếm
          </button>

          {hasFilters && (
            <button
              type="button"
              className="cgn-admin-cat-reset"
              title="Xóa bộ lọc"
              aria-label="Xóa bộ lọc"
              onClick={resetFilters}
            >
              <RotateCcw size={17} />
            </button>
          )}
        </form>

        {/* TABLE */}

        {loading ? (
          <div className="cgn-admin-cat-empty">
            <RefreshCw
              size={26}
              className="cgn-admin-cat-spin"
            />
            <p>Đang tải danh mục...</p>
          </div>
        ) : error ? (
          <div className="cgn-admin-cat-empty">
            <FolderOpen size={32} />
            <h3>Không thể tải danh mục</h3>

            <button
              type="button"
              className="cgn-admin-cat-secondary"
              onClick={() =>
                setReloadKey((value) => value + 1)
              }
            >
              Thử lại
            </button>
          </div>
        ) : categories.length === 0 ? (
          <div className="cgn-admin-cat-empty">
            <FolderOpen size={34} />

            <h3>
              {hasFilters
                ? "Không tìm thấy danh mục phù hợp"
                : "Chưa có danh mục nào"}
            </h3>

            <p>
              {hasFilters
                ? "Thử thay đổi từ khóa hoặc bộ lọc."
                : "Hãy tạo danh mục đầu tiên để bắt đầu."}
            </p>

            {hasFilters ? (
              <button
                type="button"
                className="cgn-admin-cat-secondary"
                onClick={resetFilters}
              >
                Xóa bộ lọc
              </button>
            ) : (
              <button
                type="button"
                className="cgn-admin-cat-primary"
                onClick={openCreateForm}
              >
                <Plus size={17} />
                Thêm danh mục
              </button>
            )}
          </div>
        ) : (
          <div className="cgn-admin-cat-table-wrap">
            <table className="cgn-admin-cat-table">
              <thead>
                <tr>
                  <th>Danh mục</th>
                  <th>Slug</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>

              <tbody>
                {categories.map((category) => (
                  <tr key={category._id}>
                    <td>
                      <div className="cgn-admin-cat-name-cell">
                        <span className="cgn-admin-cat-row-icon">
                          <FolderOpen size={19} />
                        </span>

                        <div>
                          <strong>
                            {category.name}
                          </strong>

                          <small>
                            {category.description ||
                              "Chưa có mô tả"}
                          </small>
                        </div>
                      </div>
                    </td>

                    <td>
                      <code className="cgn-admin-cat-slug">
                        {category.slug}
                      </code>
                    </td>

                    <td>
                      <span
                        className={`cgn-admin-cat-status ${
                          category.isActive
                            ? "active"
                            : "inactive"
                        }`}
                      >
                        {category.isActive ? (
                          <CheckCircle2 size={14} />
                        ) : (
                          <Ban size={14} />
                        )}

                        {category.isActive
                          ? "Hoạt động"
                          : "Đã ngừng"}
                      </span>
                    </td>

                    <td>
                      <div className="cgn-admin-cat-actions">
                        <button
                          type="button"
                          className="cgn-admin-cat-action edit"
                          title="Sửa danh mục"
                          disabled={Boolean(busyId) || saving}
                          onClick={() =>
                            openEditForm(category)
                          }
                        >
                          <Pencil size={15} />
                          Sửa
                        </button>

                        <button
                          type="button"
                          className="cgn-admin-cat-action status"
                          disabled={Boolean(busyId) || saving}
                          onClick={() =>
                            toggleStatus(category)
                          }
                        >
                          {busyId === category._id ? (
                            <RefreshCw
                              size={15}
                              className="cgn-admin-cat-spin"
                            />
                          ) : category.isActive ? (
                            <Ban size={15} />
                          ) : (
                            <CheckCircle2 size={15} />
                          )}

                          {category.isActive
                            ? "Ngừng"
                            : "Kích hoạt"}
                        </button>

                        <button
                          type="button"
                          className="cgn-admin-cat-action delete"
                          title="Xóa danh mục"
                          disabled={Boolean(busyId) || saving}
                          onClick={() =>
                            removeCategory(category)
                          }
                        >
                          <Trash2 size={15} />
                          Xóa
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loading && !error && (
          <Pagination
            pagination={pagination}
            onChange={(page) => {
              setFilters((previous) => ({
                ...previous,
                page,
              }));
            }}
          />
        )}
      </section>
    </div>
  );
}
