
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, CheckCircle2, GraduationCap, PlayCircle, Search } from "lucide-react";
import { getErrorMessage } from "../api/client";
import { enrollmentApi, learningProgressApi } from "../api/services";
import Alert from "../components/Alert";
import Pagination from "../components/Pagination";
import "./MyLearningPage.css";

const STATUS = {
  active: { label: "Đang học", className: "learning-status-active" },
  revoked: { label: "Đã thu hồi", className: "learning-status-revoked" },
  refunded: { label: "Đã hoàn tiền", className: "learning-status-refunded" },
};

export default function MyLearningPage() {
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [progressMap, setProgressMap] = useState({});
  const [progressAvailable, setProgressAvailable] = useState(false);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadCourses() {
      setLoading(true);
      setError("");

      try {
        const response = await enrollmentApi.mine({
          page,
          limit: 9,
          ...(status !== "all" ? { status } : {}),
        });

        if (cancelled) return;
        setItems(Array.isArray(response.data) ? response.data : []);
        setPagination(response.pagination || null);
      } catch (err) {
        if (cancelled) return;
        setItems([]);
        setPagination(null);
        setError(getErrorMessage(err, "Không thể tải khóa học của bạn."));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadCourses();
    return () => { cancelled = true; };
  }, [page, status]);

  useEffect(() => {
    let cancelled = false;

    async function loadProgress() {
      try {
        const response = await learningProgressApi.mine();
        if (cancelled) return;

        const rows = Array.isArray(response.data) ? response.data : [];
        const map = Object.fromEntries(
          rows.map((item) => [String(item.courseId), item])
        );

        setProgressMap(map);
        setProgressAvailable(true);
      } catch (err) {
        if (cancelled) return;
        console.warn("Chưa tải được tiến độ học tập:", err);
        setProgressAvailable(false);
      }
    }

    loadProgress();
    return () => { cancelled = true; };
  }, []);

  const changeStatus = (value) => {
    setStatus(value);
    setPage(1);
  };

  return (
    <div className="my-learning-page">
      <header className="learning-page-heading">
        <div className="learning-heading-content">
          <span className="learning-eyebrow"><GraduationCap size={16} /> KHÔNG GIAN HỌC TẬP</span>
          <h1>Khóa học của tôi</h1>
          <p>Quản lý khóa học đã đăng ký, theo dõi tiến độ và tiếp tục hành trình học tập của bạn.</p>
        </div>

        <Link to="/courses" className="learning-discover-button">
          <Search size={17} /> Khám phá khóa học <ArrowRight size={16} />
        </Link>
      </header>

      <div className="learning-toolbar">
        <div className="learning-toolbar-title">
          <span className="learning-toolbar-icon"><BookOpen size={19} /></span>
          <div>
            <strong>Danh sách khóa học</strong>
            <small>{pagination?.total ?? items.length} khóa học đã đăng ký</small>
          </div>
        </div>

        <label className="learning-filter">
          <span>Trạng thái</span>
          <select value={status} onChange={(e) => changeStatus(e.target.value)}>
            <option value="all">Tất cả trạng thái</option>
            <option value="active">Đang học</option>
            <option value="revoked">Đã thu hồi</option>
            <option value="refunded">Đã hoàn tiền</option>
          </select>
        </label>
      </div>

      <Alert>{error}</Alert>

      {loading ? (
        <div className="learning-course-grid">
          {[1, 2, 3].map((item) => (
            <div className="learning-skeleton" key={item}>
              <div /><span /><span /><span />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="learning-empty">
          <div className="learning-empty-icon"><BookOpen size={29} /></div>
          <h2>Chưa có khóa học nào</h2>
          <p>{status === "all" ? "Bạn chưa đăng ký khóa học. Hãy khám phá và bắt đầu học ngay." : "Không có khóa học phù hợp với trạng thái đã chọn."}</p>
          <Link to="/courses" className="learning-discover-button">Khám phá khóa học <ArrowRight size={16} /></Link>
        </div>
      ) : (
        <div className="learning-course-grid">
          {items.map((item) => {
            const course = item.course || {};
            const courseId = course._id;
            const state = STATUS[item.status] || STATUS.revoked;
            const progress = progressMap[String(courseId)];
            const hasProgress = item.status === "active" && progressAvailable && Boolean(progress);
            const percentage = hasProgress ? Math.min(100, Math.max(0, Number(progress.percentage) || 0)) : 0;
            const completed = hasProgress && progress.isCompleted;
            const continueLabel = completed ? "Xem lại khóa học" : percentage > 0 ? "Tiếp tục học" : "Bắt đầu học";
            const dateValue = item.enrolledAt || item.createdAt;
            const enrollmentDate = dateValue && !Number.isNaN(new Date(dateValue).getTime())
              ? new Date(dateValue).toLocaleDateString("vi-VN")
              : "";

            return (
              <article className="learning-course-card" key={item._id}>
                <Link to={courseId ? `/courses/${courseId}` : "/my-learning"} className="learning-course-cover" aria-label={`Xem khóa học ${course.title || ""}`}>
                  {course.coverImageUrl
                    ? <img src={course.coverImageUrl} alt={course.title || "Ảnh bìa khóa học"} loading="lazy" />
                    : <div className="learning-cover-fallback"><GraduationCap size={45} /><span>CGNdemy</span></div>}
                  <span className={`learning-cover-status ${completed ? "is-completed" : ""} ${state.className}`}>
                    {completed ? "Đã hoàn thành" : state.label}
                  </span>
                </Link>

                <div className="learning-course-body">
                  <div className="learning-course-meta">
                    <span><BookOpen size={13} /> Khóa học trực tuyến</span>
                    {enrollmentDate && <span>Tham gia: {enrollmentDate}</span>}
                  </div>

                  <h2 className="learning-course-title">
                    {courseId
                      ? <Link to={`/courses/${courseId}`}>{course.title || "Khóa học chưa có tên"}</Link>
                      : "Khóa học không còn khả dụng"}
                  </h2>

                  <p className="learning-course-instructor">
                    Giảng viên: <strong>{course.instructor?.fullName || "CGNdemy"}</strong>
                  </p>

                  <div className="learning-course-progress">
                    <div className="learning-progress-heading">
                      <span>{completed ? <CheckCircle2 size={15} /> : <BookOpen size={15} />} Tiến độ học tập</span>
                      <strong>{hasProgress ? `${percentage}%` : "—"}</strong>
                    </div>

                    <div
                      className="learning-progress-track"
                      role="progressbar"
                      aria-label={`Tiến độ khóa học ${course.title || ""}`}
                      aria-valuenow={percentage}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div className="learning-progress-fill" style={{ width: `${percentage}%` }} />
                    </div>

                    <div className="learning-progress-details">
                      {hasProgress ? (
                        <span>{progress.totalLessons ? `${progress.completedLessons}/${progress.totalLessons} bài video hoàn thành` : "Chưa có bài học video"}</span>
                      ) : item.status === "active" ? (
                        <span>Chưa đồng bộ tiến độ học tập</span>
                      ) : (
                        <span>Không có quyền truy cập bài học</span>
                      )}
                      {completed && <span className="learning-progress-done">Hoàn tất</span>}
                    </div>
                  </div>

                  <div className="learning-card-footer">
                    {item.status === "active" && courseId ? (
                      <Link className="learning-continue-button" to={`/learn/${courseId}`}>
                        {completed ? <CheckCircle2 size={18} /> : <PlayCircle size={18} />}
                        {continueLabel}
                        <ArrowRight size={17} />
                      </Link>
                    ) : (
                      <div className="learning-no-access">Khóa học hiện không khả dụng</div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Pagination pagination={pagination} onChange={setPage} />
    </div>
  );
}
