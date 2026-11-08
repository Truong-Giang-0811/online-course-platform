import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getErrorMessage } from "../../api/client";
import { cartApi, wishlistApi } from "../../api/services";
import { useAuth } from "../../context/auth-context";
import { formatPrice } from "../../utils/constants";
import "./CourseCard.css";

export default function CourseCard({ course }) {
  const instructor = course.instructor?.fullName || "Giảng viên OrbitLearn";
  const category = course.category?.name || "Khóa học";
  const { user } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const canShop = !user || user.role === "student";

  const runShoppingAction = async (action) => {
    if (!user) { navigate("/login", { state: { from: `/courses/${course._id}` } }); return; }
    if (user.role !== "student") return;
    setBusy(true);
    setFeedback("");
    try {
      const response = await action();
      setFeedback(response.message || "Đã cập nhật danh sách của bạn.");
    } catch (error) { setFeedback(getErrorMessage(error)); }
    finally { setBusy(false); }
  };

  return (
    <article className="market-course-card">
      <Link to={`/courses/${course._id}`} className="market-course-cover" aria-label={`Xem khóa học ${course.title}`}>
        {course.coverImageUrl ? <img src={course.coverImageUrl} alt={course.title} loading="lazy" /> : <span>{(course.title || "O").slice(0, 1).toUpperCase()}</span>}
        <small>{category}</small>
      </Link>
      <div className="market-course-info">
        <span className="market-course-category">{category}</span>
        <h3><Link to={`/courses/${course._id}`}>{course.title}</Link></h3>
        <p>{instructor}</p>
        <div className="market-course-bottom"><strong>{formatPrice(course.price)}</strong><Link to={`/courses/${course._id}`} aria-label="Xem chi tiết">→</Link></div>
        {canShop && (
          <div className="market-course-actions">
            {Number(course.price) > 0 && <button type="button" disabled={busy} onClick={() => runShoppingAction(() => cartApi.add(course._id))}>+ Giỏ hàng</button>}
            <button type="button" disabled={busy} onClick={() => runShoppingAction(() => wishlistApi.add(course._id))}>♡ Yêu thích</button>
          </div>
        )}
        {feedback && <small className="market-course-feedback" role="status">{feedback}</small>}
      </div>
    </article>
  );
}
