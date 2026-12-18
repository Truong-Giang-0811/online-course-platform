
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, BookOpen, ShoppingCart } from "lucide-react";
import { getErrorMessage } from "../../api/client";
import { cartApi } from "../../api/services";
import { useAuth } from "../../context/auth-context";
import { formatPrice } from "../../utils/constants";
import FavoriteHeart from "../FavoriteHeart";
import "./CourseCard.css";

export default function CourseCard({ course }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const canShop = !user || user.role === "student";

  const addToCart = async () => {
    if (!user) {
      navigate("/login", {
        state: { from: `/courses/${course._id}` },
      });
      return;
    }
    if (user.role !== "student" || busy) return;

    setBusy(true);
    setFeedback("");

    try {
      const result = await cartApi.add(course._id);
      setFeedback(result.message || "Đã thêm khóa học vào giỏ hàng.");
    } catch (err) {
      setFeedback(getErrorMessage(err, "Không thể thêm vào giỏ hàng."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="market-course-card cgn-market-card">
      <div className="cgn-market-image-wrap">
        <Link
          to={`/courses/${course._id}`}
          className="market-course-cover"
          aria-label={`Xem khóa học ${course.title}`}
        >
          {course.coverImageUrl ? (
            <img src={course.coverImageUrl} alt={course.title} loading="lazy" />
          ) : (
            <div className="cgn-market-fallback">
              <BookOpen size={35} />
              <span>CGNdemy</span>
            </div>
          )}
        </Link>

        <span className="cgn-market-image-category">
          {course.category?.name || "Khóa học"}
        </span>

        {canShop && (
          <FavoriteHeart
            courseId={course._id}
            className="cgn-market-heart"
          />
        )}
      </div>

      <div className="market-course-info cgn-market-content">
        <span className="market-course-category">
          {course.category?.name || "Học trực tuyến"}
        </span>

        <h3>
          <Link to={`/courses/${course._id}`}>
            {course.title || "Khóa học chưa có tên"}
          </Link>
        </h3>

        <p>{course.instructor?.fullName || "Giảng viên CGNdemy"}</p>

        <div className="market-course-bottom">
          <strong>{formatPrice(course.price)}</strong>
          <Link to={`/courses/${course._id}`} aria-label="Xem chi tiết khóa học">
            <ArrowRight size={17} />
          </Link>
        </div>

        {canShop && (
          <div className="market-course-actions cgn-market-actions">
            {Number(course.price) > 0 ? (
              <button type="button" disabled={busy} onClick={addToCart}>
                <ShoppingCart size={16} />
                {busy ? "Đang thêm..." : "Thêm vào giỏ"}
              </button>
            ) : (
              <Link to={`/courses/${course._id}`} className="cgn-market-detail-btn">
                Xem khóa học <ArrowRight size={15} />
              </Link>
            )}
          </div>
        )}

        {feedback && (
          <small className="market-course-feedback" role="status">
            {feedback}
          </small>
        )}
      </div>
    </article>
  );
}
