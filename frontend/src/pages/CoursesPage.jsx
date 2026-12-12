import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getErrorMessage } from "../api/client";
import { categoryApi, courseApi } from "../api/services";
import Alert from "../components/Alert";
import Pagination from "../components/Pagination";
import { useAuth } from "../context/auth-context";
import { formatPrice, getCourseStatusLabel } from "../utils/constants";
import "./InstructorWorkspace.css";

export default function CoursesPage({ mine = false }) {
  const { user } = useAuth();
  const role = user?.role || "student";
  const canFilterStatus = role === "instructor" || role === "admin";
  const canCreate = role === "instructor" || role === "admin";
  const [filters, setFilters] = useState({ keyword: "", category: "", status: "", page: 1 });
  const [keywordInput, setKeywordInput] = useState("");
  const [categories, setCategories] = useState([]);
  const [courses, setCourses] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let ignore = false;
    categoryApi.list({ limit: 50, sortBy: "name", sortOrder: "asc" })
      .then((res) => { if (!ignore) setCategories(res.data || []); })
      .catch(() => { if (!ignore) setCategories([]); });
    return () => { ignore = true; };
  }, []);

  useEffect(() => {
    let ignore = false;
    setLoading(true);
    setError("");
    const params = Object.fromEntries(Object.entries({ ...filters, limit: 9 }).filter(([, value]) => value !== ""));
    (mine ? courseApi.mine(params) : courseApi.list(params))
      .then((res) => {
        if (ignore) return;
        setCourses(res.data || []);
        setPagination(res.pagination || null);
      })
      .catch((err) => { if (!ignore) setError(getErrorMessage(err, "Không thể tải danh sách khóa học.")); })
      .finally(() => { if (!ignore) setLoading(false); });
    return () => { ignore = true; };
  }, [filters, mine]);

  const title = mine ? "Khóa học của tôi" : role === "admin" ? "Quản lý khóa học" : "Khám phá khóa học";
  const subtitle = mine
    ? "Theo dõi trạng thái và quản lý toàn bộ nội dung giảng dạy của bạn."
    : "Tìm kiếm và khám phá các khóa học đang có trên OrbitLearn.";

  return (
    <div className="instructor-workspace stack">
      <section className="workspace-page-heading">
        <div>
          <span className="workspace-eyebrow">INSTRUCTOR WORKSPACE</span>
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>
        {canCreate && <Link to="/courses/new" className="btn btn-primary workspace-create-button">＋ Tạo khóa học mới</Link>}
      </section>

      {mine && (
        <div className="workspace-summary-strip">
          <div><span className="workspace-summary-icon">▤</span><span><strong>{pagination?.total ?? courses.length}</strong><small>Tổng khóa học</small></span></div>
          <div><span className="workspace-summary-icon published">✓</span><span><strong>{courses.filter((course) => course.status === "published").length}</strong><small>Đã xuất bản trong trang này</small></span></div>
          <div><span className="workspace-summary-icon draft">✎</span><span><strong>{courses.filter((course) => course.status === "draft").length}</strong><small>Bản nháp trong trang này</small></span></div>
        </div>
      )}

      <form className="workspace-filter-panel" onSubmit={(event) => {
        event.preventDefault();
        setFilters((current) => ({ ...current, keyword: keywordInput.trim(), page: 1 }));
      }}>
        <label className="workspace-search-field"><span>⌕</span><input value={keywordInput} onChange={(event) => setKeywordInput(event.target.value)} placeholder="Tìm theo tên hoặc mô tả khóa học..." /></label>
        <select aria-label="Lọc theo danh mục" value={filters.category} onChange={(event) => setFilters((current) => ({ ...current, category: event.target.value, page: 1 }))}>
          <option value="">Tất cả danh mục</option>
          {categories.map((category) => <option key={category._id} value={category._id}>{category.name}</option>)}
        </select>
        {canFilterStatus && <select aria-label="Lọc theo trạng thái" value={filters.status} onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value, page: 1 }))}>
          <option value="">Tất cả trạng thái</option>
          <option value="draft">Nháp</option>
          <option value="pending">Đang chờ kiểm duyệt</option>
          <option value="published">Đã xuất bản</option>
          <option value="rejected">Bị từ chối</option>
        </select>}
        <button className="btn btn-primary" type="submit">Tìm kiếm</button>
      </form>

      <div className="workspace-list-heading"><div><h2>{mine ? "Danh sách khóa học" : "Kết quả khóa học"}</h2><p>{pagination?.total != null ? `${pagination.total} khóa học` : "Các khóa học hiện có"}</p></div></div>
      <Alert>{error}</Alert>

      {loading ? (
        <div className="workspace-course-grid">{Array.from({ length: 6 }).map((_, index) => <div className="workspace-course-skeleton" key={index}><i /><span /><span /><b /></div>)}</div>
      ) : courses.length === 0 ? (
        <div className="workspace-empty">
          <span>▤</span><strong>{mine ? "Bạn chưa tạo khóa học nào" : "Không tìm thấy khóa học"}</strong>
          <p>{mine ? "Bắt đầu xây dựng khóa học đầu tiên và chia sẻ kiến thức của bạn." : "Thử thay đổi từ khóa hoặc bộ lọc tìm kiếm."}</p>
          {mine && canCreate ? <Link to="/courses/new" className="btn btn-primary">＋ Tạo khóa học đầu tiên</Link> : <button className="btn" onClick={() => { setKeywordInput(""); setFilters({ keyword: "", category: "", status: "", page: 1 }); }}>Xóa bộ lọc</button>}
        </div>
      ) : (
        <div className="workspace-course-grid">
          {courses.map((course) => (
            <article className="workspace-course-card" key={course._id}>
              <Link to={`/courses/${course._id}`} className="workspace-course-cover">
                {course.coverImageUrl ? <img src={course.coverImageUrl} alt={course.title} loading="lazy" /> : <span>{course.title?.charAt(0)?.toUpperCase() || "O"}</span>}
                <small>{course.category?.name || "Chưa phân loại"}</small>
              </Link>
              <div className="workspace-course-card-body">
                <div className="workspace-course-meta">
                  <span>{course.category?.name || "Chưa phân loại"}</span>
                  {canFilterStatus && <span className={`badge status-${course.status}`}>{getCourseStatusLabel(course)}</span>}
                </div>
                <h3><Link to={`/courses/${course._id}`}>{course.title}</Link></h3>
                <p>{course.description || "Chưa có mô tả khóa học."}</p>
                <div className="workspace-course-card-footer">
                  <strong>{formatPrice(course.price)}</strong>
                  <div className="workspace-course-card-actions">
                    <Link className="workspace-course-detail-link" to={`/courses/${course._id}`}>
                      {role === "admin" && course.moderationStatus === "needs_review" ? "Kiểm duyệt" : mine ? "Quản lý" : "Xem chi tiết"}
                    </Link>
                    {(mine || role === "admin") && ["draft", "rejected"].includes(course.status) && (
                      <Link className="workspace-course-edit-link" to={`/courses/${course._id}/edit`}>
                        ✎ Chỉnh sửa
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
      <Pagination pagination={pagination} onChange={(page) => setFilters((current) => ({ ...current, page }))} />
    </div>
  );
}
