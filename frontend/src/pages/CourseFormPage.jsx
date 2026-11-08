import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { getErrorMessage } from "../api/client";
import { categoryApi, courseApi, tagApi, uploadApi } from "../api/services";
import Alert from "../components/Alert";
import FileUploadButton from "../components/FileUploadButton";
import { IMAGE_ACCEPT, MAX_IMAGE_MB } from "../utils/constants";
import { useAuth } from "../context/auth-context";
import { validateCourse } from "../utils/validation";
import "./InstructorWorkspace.css";

const EMPTY = { title: "", description: "", coverImageUrl: "", category: "", price: "0", instructor: "" };

export default function CourseFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const { user } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [categories, setCategories] = useState([]);
  const [tags, setTags] = useState([]);
  const [selectedTags, setSelectedTags] = useState([]);
  const [loading, setLoading] = useState(isEdit);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let ignore = false;
    Promise.all([
      categoryApi.list({ limit: 50, sortBy: "name", sortOrder: "asc", ...(user.role === "admin" ? { isActive: true } : {}) }),
      tagApi.list({ limit: 50, isActive: true, sortBy: "name", sortOrder: "asc" }),
    ]).then(([categoryResult, tagResult]) => {
      if (ignore) return;
      setCategories(categoryResult.data || []);
      setTags(tagResult.data || []);
    }).catch((err) => { if (!ignore) setError(getErrorMessage(err)); });
    return () => { ignore = true; };
  }, [user.role]);

  useEffect(() => {
    if (!isEdit) return;
    let ignore = false;
    courseApi.get(id).then((res) => {
      if (ignore) return;
      const course = res.data;
      setForm({
        title: course.title || "",
        description: course.description || "",
        coverImageUrl: course.coverImageUrl || "",
        category: course.category?._id || "",
        price: String(course.price ?? 0),
        instructor: course.instructor?._id || "",
      });
      setSelectedTags((course.tags || []).map((tag) => tag._id || tag));
    }).catch((err) => { if (!ignore) setError(getErrorMessage(err)); })
      .finally(() => { if (!ignore) setLoading(false); });
    return () => { ignore = true; };
  }, [id, isEdit]);

  const update = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    const validationError = validateCourse(form);
    if (validationError) { setError(validationError); return; }
    if (!isEdit && user.role === "admin" && !form.instructor.trim()) {
      setError("Vui lòng cung cấp Instructor ID.");
      return;
    }
    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      coverImageUrl: form.coverImageUrl.trim(),
      category: form.category,
      tags: selectedTags,
      price: Number(form.price),
    };
    if (!isEdit && user.role === "admin") payload.instructor = form.instructor.trim();

    setSubmitting(true);
    setError("");
    try {
      const result = isEdit ? await courseApi.update(id, payload) : await courseApi.create(payload);
      navigate(`/courses/${result.data._id}`);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <div className="workspace-form-loading"><i /><i /></div>;

  return (
    <div className="instructor-workspace course-editor-page">
      <div className="workspace-form-breadcrumb"><Link to="/my-courses">Khóa học của tôi</Link><span>/</span><strong>{isEdit ? "Chỉnh sửa khóa học" : "Tạo khóa học"}</strong></div>
      <section className="workspace-page-heading">
        <div><span className="workspace-eyebrow">COURSE BUILDER · STEP 01</span><h1>{isEdit ? "Chỉnh sửa khóa học" : "Tạo khóa học mới"}</h1><p>Thiết lập thông tin cơ bản trước khi xây dựng chương trình học.</p></div>
      </section>

      <form className="workspace-editor-layout" onSubmit={handleSubmit} noValidate>
        <main className="workspace-editor-main">
          <section className="workspace-editor-card">
            <div className="workspace-editor-section-title"><span>01</span><div><h2>Thông tin cơ bản</h2><p>Giới thiệu nội dung và mục tiêu của khóa học.</p></div></div>
            <Alert>{error}</Alert>
            <label className="workspace-field">Tiêu đề khóa học <b>*</b>
              <input value={form.title} maxLength={180} onChange={update("title")} placeholder="Ví dụ: Lập trình React từ cơ bản đến nâng cao" />
              <small>Tên khóa học nên ngắn gọn, rõ ràng và thể hiện nội dung chính.</small>
            </label>
            <label className="workspace-field">Mô tả khóa học <b>*</b>
              <textarea rows={7} value={form.description} onChange={update("description")} placeholder="Mô tả kiến thức, kỹ năng và những gì học viên có thể đạt được..." />
              <small>Viết rõ nội dung và giá trị mà khóa học mang lại.</small>
            </label>
          </section>

          <section className="workspace-editor-card">
            <div className="workspace-editor-section-title"><span>02</span><div><h2>Ảnh bìa khóa học</h2><p>Ảnh đại diện giúp khóa học nổi bật trong danh sách.</p></div></div>
            <label className="workspace-field">Đường dẫn ảnh bìa
              <input value={form.coverImageUrl} placeholder="https://..." onChange={update("coverImageUrl")} />
            </label>
            <div className="workspace-upload-row">
              <FileUploadButton label="Tải ảnh từ thiết bị" accept={IMAGE_ACCEPT} maxSizeMb={MAX_IMAGE_MB} upload={uploadApi.image}
                onUploaded={(data) => setForm((current) => ({ ...current, coverImageUrl: data.url }))} onError={setError} />
              <span>JPG, PNG, WEBP, GIF · tối đa {MAX_IMAGE_MB}MB</span>
            </div>
            {form.coverImageUrl ? <div className="workspace-cover-preview"><img src={form.coverImageUrl} alt="Ảnh bìa xem trước" /><span>Ảnh bìa xem trước</span></div>
              : <div className="workspace-cover-placeholder"><span>▧</span><strong>Chưa có ảnh bìa</strong><small>Nhập URL hoặc tải ảnh từ thiết bị.</small></div>}
          </section>

          <section className="workspace-editor-card">
            <div className="workspace-editor-section-title"><span>03</span><div><h2>Danh mục và thẻ</h2><p>Giúp học viên tìm thấy khóa học dễ dàng hơn.</p></div></div>
            <label className="workspace-field">Danh mục <b>*</b>
              <select value={form.category} onChange={update("category")}><option value="">-- Chọn danh mục --</option>{categories.map((category) => <option key={category._id} value={category._id}>{category.name}</option>)}</select>
            </label>
            <div className="workspace-field">
              <span className="workspace-field-label">Tag khóa học</span>
              {tags.length ? <div className="workspace-tag-options">{tags.map((tag) => <label key={tag._id} className={`workspace-tag-option ${selectedTags.includes(tag._id) ? "selected" : ""}`}>
                <input type="checkbox" checked={selectedTags.includes(tag._id)} onChange={(event) => setSelectedTags((current) => event.target.checked ? [...current, tag._id] : current.filter((tagId) => tagId !== tag._id))} /><span>#{tag.name}</span>
              </label>)}</div> : <p className="workspace-inline-note">Chưa có Tag đang hoạt động. Admin có thể tạo Tag trong mục Quản lý Tag.</p>}
              <small>Có thể chọn nhiều Tag cho một khóa học.</small>
            </div>
          </section>
        </main>

        <aside className="workspace-editor-aside">
          <section className="workspace-editor-card workspace-publish-card">
            <div className="workspace-editor-section-title"><span>04</span><div><h2>Giá khóa học</h2><p>Thiết lập học phí (VNĐ).</p></div></div>
            <label className="workspace-field">Giá bán
              <div className="workspace-price-input"><input type="number" min="0" step="1000" value={form.price} onChange={update("price")} /><span>₫</span></div>
              <small>Nhập 0 nếu khóa học miễn phí.</small>
            </label>
            {!isEdit && user.role === "admin" && <label className="workspace-field">Instructor ID <b>*</b><input value={form.instructor} placeholder="ObjectId của giảng viên" onChange={update("instructor")} /></label>}
            <div className="workspace-publish-hint"><span>ⓘ</span><p>Khóa học được tạo theo trạng thái mặc định của Backend. Bạn có thể quản lý xuất bản tại trang chi tiết.</p></div>
            <button className="btn btn-primary workspace-submit" disabled={submitting}>{submitting ? "Đang lưu..." : isEdit ? "Lưu thay đổi" : "Tạo khóa học"}</button>
            <button type="button" className="btn workspace-cancel" onClick={() => navigate(-1)}>Hủy</button>
          </section>
          <div className="workspace-editor-tip"><strong>Gợi ý</strong><p>Hoàn thiện tiêu đề, mô tả và ảnh bìa trước. Sau khi tạo khóa học, bạn có thể thêm các chương và bài học trong Course Builder.</p></div>
        </aside>
      </form>
    </div>
  );
}
