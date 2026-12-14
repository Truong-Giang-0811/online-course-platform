import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, BookOpen, ImagePlus, FolderOpen, Tags, Wallet, Save, Info, RefreshCw } from "lucide-react";

import { getErrorMessage } from "../api/client";
import { categoryApi, courseApi, tagApi, uploadApi } from "../api/services";
import Alert from "../components/Alert";
import FileUploadButton from "../components/FileUploadButton";
import { IMAGE_ACCEPT, MAX_IMAGE_MB } from "../utils/constants";
import { useAuth } from "../context/auth-context";
import { validateCourse } from "../utils/validation";
import "./CourseFormPage.css";

const EMPTY_FORM = {
  title: "",
  description: "",
  coverImageUrl: "",
  category: "",
  price: "0",
};

const getId = (value) => {
  if (!value) return "";
  if (typeof value === "string") return value;
  return String(value._id || value.id || "");
};

const getRows = (response) => {
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.data?.items)) return response.data.items;
  return [];
};

// Tải đầy đủ danh mục và thẻ qua các trang API.
const loadAllOptions = async (list, isCancelled) => {
  const rows = new Map();
  let page = 1;

  while (!isCancelled()) {
    const response = await list({
      page,
      limit: 50,
      isActive: true,
      sortBy: "name",
      sortOrder: "asc",
    });

    if (isCancelled()) return [];

    for (const item of getRows(response)) {
      const id = getId(item);
      if (id && item.isActive !== false) rows.set(id, item);
    }

    const totalPages = response?.pagination?.totalPages;

    if (!Number.isInteger(totalPages) || totalPages < 0) {
      throw new Error("Thông tin phân trang không hợp lệ.");
    }

    if (page >= totalPages) break;
    page += 1;
  }

  return [...rows.values()];
};

export default function CourseFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isEdit = Boolean(id);

  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [categories, setCategories] = useState([]);
  const [tags, setTags] = useState([]);
  const [originalTags, setOriginalTags] = useState([]);
  const [selectedTags, setSelectedTags] = useState([]);
  const [courseStatus, setCourseStatus] = useState("draft");

  const [loading, setLoading] = useState(isEdit);
  const [submitting, setSubmitting] = useState(false);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [optionsRetry, setOptionsRetry] = useState(0);
  const [courseLoadFailed, setCourseLoadFailed] = useState(false);

  const [error, setError] = useState("");
  const [optionsError, setOptionsError] = useState("");

  // LOAD CATEGORIES & TAGS
  useEffect(() => {
    let cancelled = false;

    const loadOptions = async () => {
      setOptionsLoading(true);
      setOptionsError("");

      try {
        const [categoryRows, tagRows] = await Promise.all([
          loadAllOptions(categoryApi.list, () => cancelled),
          loadAllOptions(tagApi.list, () => cancelled),
        ]);

        if (cancelled) return;

        setCategories(categoryRows);
        setTags(tagRows);
      } catch (err) {
        if (!cancelled) {
          setOptionsError(getErrorMessage(err, "Không thể tải danh mục và thẻ khóa học."));
        }
      } finally {
        if (!cancelled) setOptionsLoading(false);
      }
    };

    loadOptions();

    return () => {
      cancelled = true;
    };
  }, [optionsRetry]);

  // LOAD COURSE FOR EDITING
  useEffect(() => {
    if (!isEdit) {
      setForm({ ...EMPTY_FORM });
      setOriginalTags([]);
      setSelectedTags([]);
      setCourseStatus("draft");
      setCourseLoadFailed(false);
      setLoading(false);
      setError("");
      return;
    }

    let cancelled = false;

    const loadCourse = async () => {
      setLoading(true);
      setCourseLoadFailed(false);

      try {
        const response = await courseApi.get(id);

        if (cancelled) return;

        const course = response?.data;

        if (!course) {
          setCourseLoadFailed(true);
          setError("Không tìm thấy thông tin khóa học.");
          return;
        }

        const instructorId = getId(course.instructor);
        const currentUserId = getId(user);

        if (instructorId && currentUserId && instructorId !== currentUserId) {
          setCourseLoadFailed(true);
          setError("Bạn không có quyền chỉnh sửa khóa học này.");
          return;
        }

        setForm({
          title: course.title || "",
          description: course.description || "",
          coverImageUrl: course.coverImageUrl || "",
          category: getId(course.category),
          price: String(course.price ?? 0),
        });

        const existingTags = Array.isArray(course.tags)
          ? course.tags.filter((tag) => getId(tag))
          : [];

        setOriginalTags(existingTags.map((tag) => ({
          _id: getId(tag),
          name: tag.name || getId(tag),
        })));

        setSelectedTags([...new Set(existingTags.map(getId))]);
        setCourseStatus(course.status || "draft");
        setError("");
      } catch (err) {
        if (cancelled) return;

        setCourseLoadFailed(true);
        setError(getErrorMessage(err, "Không thể tải thông tin khóa học."));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadCourse();

    return () => {
      cancelled = true;
    };
  }, [id, isEdit, user]);

  // FIELD HELPERS
  const updateField = (field, value) => {
    setForm((previous) => ({ ...previous, [field]: value }));
    setError("");
  };

  const toggleTag = (tagId) => {
    setSelectedTags((previous) =>
      previous.includes(tagId)
        ? previous.filter((value) => value !== tagId)
        : [...previous, tagId]
    );
  };

  const handleUploadedImage = (uploaded) => {
    if (!uploaded?.url) {
      setError("Không nhận được đường dẫn ảnh sau khi tải lên.");
      return;
    }

    updateField("coverImageUrl", uploaded.url);
  };

  // SAVE COURSE
  const handleSubmit = async (event) => {
    event.preventDefault();

    if (submitting || optionsLoading || optionsError || courseLoadFailed || user?.role !== "instructor") {
      return;
    }

    setError("");

    if (!categories.some((category) => getId(category) === form.category)) {
      setError("Vui lòng chọn danh mục đang hoạt động.");
      return;
    }

    const validationError = validateCourse(form);

    if (validationError) {
      setError(validationError);
      return;
    }

    const price = Number(form.price);

    if (!Number.isFinite(price) || price < 0) {
      setError("Giá khóa học phải lớn hơn hoặc bằng 0.");
      return;
    }

    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      coverImageUrl: form.coverImageUrl.trim(),
      category: form.category,
      tags: selectedTags,
      price,
    };

    setSubmitting(true);

    try {
      const response = isEdit
        ? await courseApi.update(id, payload)
        : await courseApi.create(payload);

      const courseId = getId(response?.data) || id;

      if (!courseId) {
        setError("Không nhận được mã khóa học sau khi lưu.");
        return;
      }

      navigate(`/courses/${courseId}`, { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, "Không thể lưu khóa học."));
    } finally {
      setSubmitting(false);
    }
  };

  // ACCESS CONTROL
  if (user?.role !== "instructor") {
    return <Navigate to="/dashboard" replace />;
  }

  if (loading) {
    return (
      <div className="cgn-course-editor-loading">
        <RefreshCw size={24} className="cgn-course-editor-spin" />
        <span>Đang tải thông tin khóa học...</span>
      </div>
    );
  }

  const activeTagIds = new Set(tags.map(getId));

  const retainedTags = originalTags.filter((tag) =>
    !activeTagIds.has(getId(tag)) && selectedTags.includes(getId(tag))
  );

  const statusLabel = {
    draft: "Bản nháp",
    published: "Đã xuất bản",
    pending: "Chờ kiểm duyệt",
    rejected: "Bị từ chối",
  }[courseStatus] || courseStatus;

  return (
    <div className="cgn-course-editor">

      {/* BREADCRUMB */}
      <div className="cgn-course-editor-breadcrumb">
        <Link to="/my-courses">
          <ArrowLeft size={16} />
          Khóa học của tôi
        </Link>
        <span>/</span>
        <strong>{isEdit ? "Chỉnh sửa khóa học" : "Tạo khóa học"}</strong>
      </div>

      {/* PAGE HEADER */}
      <header className="cgn-course-editor-heading">
        <h1>{isEdit ? "Chỉnh sửa khóa học" : "Tạo khóa học mới"}</h1>
        <p>
          {isEdit
            ? "Cập nhật thông tin và phần giới thiệu khóa học."
            : "Hoàn thiện thông tin để bắt đầu xây dựng nội dung giảng dạy."}
        </p>
      </header>

      <Alert>{error}</Alert>
      <Alert>{optionsError}</Alert>

      {optionsError && (
        <button
          type="button"
          className="cgn-course-editor-options-retry"
          onClick={() => setOptionsRetry((value) => value + 1)}
        >
          <RefreshCw size={15} />
          Thử tải lại danh mục và thẻ
        </button>
      )}

      <form className="cgn-course-editor-layout" onSubmit={handleSubmit} noValidate>

        <main className="cgn-course-editor-main">

          {/* BASIC INFORMATION */}
          <section className="cgn-course-editor-card">
            <div className="cgn-course-editor-card-heading">
              <span className="cgn-course-editor-icon">
                <BookOpen size={21} />
              </span>
              <div>
                <h2>Thông tin cơ bản</h2>
                <p>Giới thiệu nội dung và kiến thức học viên sẽ nhận được.</p>
              </div>
            </div>

            <div className="cgn-course-editor-field">
              <label htmlFor="course-title">Tên khóa học <b>*</b></label>

              <input
                id="course-title"
                type="text"
                required
                maxLength={180}
                value={form.title}
                onChange={(event) => updateField("title", event.target.value)}
                placeholder="Nhập tên khóa học"
                disabled={submitting}
              />

              <small>{form.title.length}/180 ký tự.</small>
            </div>

            <div className="cgn-course-editor-field">
              <label htmlFor="course-description">Mô tả khóa học <b>*</b></label>

              <textarea
                id="course-description"
                required
                maxLength={20000}
                value={form.description}
                onChange={(event) => updateField("description", event.target.value)}
                placeholder="Giới thiệu nội dung, mục tiêu và kiến thức học viên sẽ nhận được..."
                disabled={submitting}
              />

              <small>{form.description.length.toLocaleString("vi-VN")}/20.000 ký tự.</small>
            </div>
          </section>

          {/* COVER IMAGE */}
          <section className="cgn-course-editor-card">
            <div className="cgn-course-editor-card-heading">
              <span className="cgn-course-editor-icon">
                <ImagePlus size={21} />
              </span>
              <div>
                <h2>Ảnh bìa khóa học</h2>
                <p>Chọn ảnh phù hợp với chủ đề và nội dung giảng dạy.</p>
              </div>
            </div>

            <div className="cgn-course-editor-field">
              <label htmlFor="course-cover">Đường dẫn ảnh bìa</label>

              <input
                id="course-cover"
                type="url"
                value={form.coverImageUrl}
                onChange={(event) => updateField("coverImageUrl", event.target.value)}
                placeholder="https://..."
                disabled={submitting}
              />
            </div>

            <div className="cgn-course-editor-upload">
              <FileUploadButton
                label="Tải ảnh từ thiết bị"
                accept={IMAGE_ACCEPT}
                maxSizeMb={MAX_IMAGE_MB}
                upload={uploadApi.image}
                onUploaded={handleUploadedImage}
                onError={setError}
              />

              <span>JPG, PNG, WEBP, GIF — tối đa {MAX_IMAGE_MB}MB</span>
            </div>

            {form.coverImageUrl ? (
              <div className="cgn-course-editor-preview">
                <img src={form.coverImageUrl} alt="Xem trước ảnh bìa khóa học" />

                <button type="button" disabled={submitting} onClick={() => updateField("coverImageUrl", "")}>
                  Xóa ảnh
                </button>
              </div>
            ) : (
              <div className="cgn-course-editor-no-image">
                <ImagePlus size={30} />
                <strong>Chưa có ảnh bìa</strong>
                <span>Tải ảnh hoặc nhập đường dẫn ảnh.</span>
              </div>
            )}
          </section>

          {/* CATEGORY / TAGS */}
          <section className="cgn-course-editor-card">
            <div className="cgn-course-editor-card-heading">
              <span className="cgn-course-editor-icon">
                <FolderOpen size={21} />
              </span>
              <div>
                <h2>Danh mục và thẻ</h2>
                <p>Giúp học viên tìm kiếm khóa học dễ dàng hơn.</p>
              </div>
            </div>

            {/* CATEGORY */}
            <div className="cgn-course-editor-field">
              <label htmlFor="course-category">Danh mục <b>*</b></label>

              <select
                id="course-category"
                required
                value={form.category}
                onChange={(event) => updateField("category", event.target.value)}
                disabled={submitting || optionsLoading || Boolean(optionsError)}
              >
                <option value="">
                  {optionsLoading ? "Đang tải danh mục..." : "Chọn danh mục"}
                </option>

                {!optionsLoading && !optionsError && form.category &&
                  !categories.some((category) => getId(category) === form.category) && (
                    <option value={form.category} disabled>
                      Danh mục cũ không còn hoạt động — hãy chọn danh mục khác
                    </option>
                  )
                }

                {categories.map((category) => (
                  <option key={getId(category)} value={getId(category)}>
                    {category.name}
                  </option>
                ))}
              </select>
            </div>

            {/* TAG SELECTION */}
            <div className="cgn-course-editor-field">
              <div className="cgn-course-editor-tag-heading">
                <span>
                  <Tags size={16} />
                  Thẻ khóa học
                  <small>(không bắt buộc)</small>
                </span>

                <span className="cgn-course-editor-tag-count">
                  Đã chọn {selectedTags.length} thẻ
                </span>
              </div>

              <small>Có thể chọn nhiều thẻ phù hợp với nội dung khóa học.</small>

              {optionsLoading ? (
                <p className="cgn-course-editor-muted" role="status">
                  Đang tải thẻ khóa học...
                </p>
              ) : optionsError ? (
                <p className="cgn-course-editor-muted">
                  Không thể tải thẻ. Vui lòng thử lại.
                </p>
              ) : (
                <>
                  {tags.length > 0 ? (
                    <div className="cgn-course-editor-tags" role="group" aria-label="Thẻ đang hoạt động">
                      {tags.map((tag) => {
                        const tagId = getId(tag);
                        const checked = selectedTags.includes(tagId);

                        return (
                          <label key={tagId} className={`cgn-course-editor-tag ${checked ? "selected" : ""}`}>
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={submitting || courseLoadFailed}
                              onChange={() => toggleTag(tagId)}
                            />
                            <span>{tag.name}</span>
                          </label>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="cgn-course-editor-muted">
                      Chưa có thẻ khóa học đang hoạt động.
                    </p>
                  )}

                  {/* OLD INACTIVE TAGS */}
                  {retainedTags.length > 0 && (
                    <div className="cgn-course-editor-retained-tags">
                      <div className="cgn-course-editor-retained-heading">
                        <Info size={17} />
                        <strong>Thẻ cũ không còn hoạt động</strong>
                      </div>

                      <p>
                        Bạn có thể giữ lại các thẻ đã gắn trước đó hoặc bỏ chọn.
                        Sau khi bỏ chọn, thẻ sẽ không thể được chọn lại tại đây.
                      </p>

                      <div className="cgn-course-editor-tags" role="group" aria-label="Thẻ cũ không còn khả dụng">
                        {retainedTags.map((tag) => (
                          <label key={getId(tag)} className="cgn-course-editor-tag selected inactive">
                            <input
                              type="checkbox"
                              checked
                              disabled={submitting || courseLoadFailed}
                              onChange={() => toggleTag(getId(tag))}
                            />
                            <span>{tag.name} (Thẻ cũ)</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </section>
        </main>

        {/* RIGHT SIDEBAR */}
        <aside className="cgn-course-editor-aside">
          <section className="cgn-course-editor-card">
            <div className="cgn-course-editor-card-heading">
              <span className="cgn-course-editor-icon">
                <Wallet size={21} />
              </span>
              <div>
                <h2>Học phí</h2>
                <p>Thiết lập giá bán khóa học.</p>
              </div>
            </div>

            <div className="cgn-course-editor-field">
              <label htmlFor="course-price">Giá khóa học (VNĐ)</label>

              <input
                id="course-price"
                type="number"
                min="0"
                step="1000"
                value={form.price}
                onChange={(event) => updateField("price", event.target.value)}
                disabled={submitting}
              />

              <small>Nhập 0 cho khóa học miễn phí.</small>
            </div>

            {isEdit && (
              <div className="cgn-course-editor-status">
                <Info size={17} />
                <span>Trạng thái: <strong>{statusLabel}</strong></span>
              </div>
            )}

            <button
              type="submit"
              className="cgn-course-editor-submit"
              disabled={submitting || optionsLoading || courseLoadFailed || Boolean(optionsError)}
            >
              {submitting
                ? <RefreshCw size={18} className="cgn-course-editor-spin" />
                : <Save size={18} />
              }

              {submitting ? "Đang lưu..." : isEdit ? "Lưu thay đổi" : "Tạo khóa học"}
            </button>

            <Link to={isEdit ? `/courses/${id}` : "/my-courses"} className="cgn-course-editor-cancel">
              Hủy
            </Link>
          </section>

          <div className="cgn-course-editor-tip">
            <Info size={19} />
            <p>
              {isEdit
                ? "Chỉ có thể chỉnh sửa thông tin khi khóa học ở trạng thái bản nháp hoặc bị từ chối. Hãy gỡ xuất bản trước khi chỉnh sửa khóa học đã xuất bản."
                : "Sau khi tạo khóa học, bạn có thể thêm chương và bài học tại trang chi tiết."}
            </p>
          </div>
        </aside>
      </form>
    </div>
  );
}