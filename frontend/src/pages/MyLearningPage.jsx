import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getErrorMessage } from "../api/client";
import { enrollmentApi } from "../api/services";
import Alert from "../components/Alert";
import Pagination from "../components/Pagination";
import { formatPrice } from "../utils/constants";
import "./MyLearningPage.css";

const STATUS = {
  active: { label: "Đang học", className: "learning-status-active" },
  revoked: { label: "Đã thu hồi", className: "learning-status-revoked" },
  refunded: { label: "Đã hoàn tiền", className: "learning-status-refunded" },
};

export default function MyLearningPage() {
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let ignore = false;
    setLoading(true);
    setError("");
    enrollmentApi.mine({ page, limit: 9, ...(status !== "all" ? { status } : {}) })
      .then((res) => {
        if (ignore) return;
        setItems(res.data || []);
        setPagination(res.pagination || null);
      })
      .catch((err) => !ignore && setError(getErrorMessage(err, "Không thể tải khóa học của bạn.")))
      .finally(() => !ignore && setLoading(false));
    return () => { ignore = true; };
  }, [page, status]);

  const changeStatus = (value) => { setStatus(value); setPage(1); };

  return (
    <div className="my-learning-page">
      <header className="learning-page-heading">
        <div><span className="learning-eyebrow">STUDENT WORKSPACE</span><h1>Khóa học của tôi</h1><p>Tiếp tục hành trình học tập từ những khóa học bạn đã đăng ký.</p></div>
        <Link className="btn btn-primary" to="/courses">Khám phá khóa học</Link>
      </header>
      <div className="learning-toolbar">
        <div><strong>Danh sách đăng ký</strong><span>{pagination?.total ?? items.length} khóa học</span></div>
        <select aria-label="Lọc trạng thái đăng ký" value={status} onChange={(e) => changeStatus(e.target.value)}>
          <option value="all">Tất cả trạng thái</option><option value="active">Đang học</option><option value="revoked">Đã thu hồi</option><option value="refunded">Đã hoàn tiền</option>
        </select>
      </div>
      <Alert>{error}</Alert>
      {loading ? <div className="learning-empty">Đang tải danh sách khóa học...</div> : items.length === 0 ? (
        <div className="learning-empty"><div className="learning-empty-icon">▤</div><h2>Chưa có khóa học nào</h2><p>Các khóa học bạn đăng ký sẽ xuất hiện tại đây.</p><Link className="btn btn-primary" to="/courses">Tìm khóa học</Link></div>
      ) : (
        <div className="learning-course-grid">
          {items.map((item) => {
            const course = item.course || {};
            const state = STATUS[item.status] || STATUS.revoked;
            const awaitingModeration = item.status === "active" && ["pending", "rejected"].includes(course.status);
            return <article className="learning-course-card" key={item._id}>
              <div className="learning-course-cover">
                {course.coverImageUrl ? <img src={course.coverImageUrl} alt={course.title || "Khóa học"} /> : <span>ORBITLEARN</span>}
              </div>
              <div className="learning-course-body">
                <div className="learning-card-meta"><span className={`learning-status ${state.className}`}>{state.label}</span><small>{new Date(item.enrolledAt || item.createdAt).toLocaleDateString("vi-VN")}</small></div>
                <h2>{course.title || "Khóa học không còn khả dụng"}</h2>
                <p>Giảng viên: {course.instructor?.fullName || "OrbitLearn"}</p>
                <div className="learning-card-footer"><strong>{formatPrice(course.price)}</strong>{item.status === "active" && !awaitingModeration ? <Link className="btn btn-primary btn-sm" to={`/learn/${course._id}`}>Tiếp tục học</Link> : <span className="learning-no-access">{awaitingModeration ? "Đang chờ kiểm duyệt" : "Không có quyền học"}</span>}</div>
              </div>
            </article>;
          })}
        </div>
      )}
      <Pagination pagination={pagination} onChange={setPage} />
    </div>
  );
}
