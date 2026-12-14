
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft, ArrowRight, BookOpen, Heart, ShoppingCart, Trash2
} from "lucide-react";
import { getErrorMessage } from "../api/client";
import { cartApi, wishlistApi } from "../api/services";
import Alert from "../components/Alert";
import FavoriteHeart from "../components/FavoriteHeart";
import { formatPrice } from "../utils/constants";
import "./ShoppingPages.css";

export default function WishlistPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadWishlist = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await wishlistApi.get();
      setItems(response.data?.items || []);
    } catch (err) {
      setError(getErrorMessage(err, "Không thể tải danh sách yêu thích."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWishlist();
  }, [loadWishlist]);

  const removeItem = async (id) => {
    if (busyId) return;
    setBusyId(id);
    setError("");
    setNotice("");

    try {
      const response = await wishlistApi.remove(id);
      setItems(response.data?.items || []);
      setNotice("Đã bỏ khóa học khỏi danh sách yêu thích.");
    } catch (err) {
      setError(getErrorMessage(err, "Không thể bỏ yêu thích."));
    } finally {
      setBusyId("");
    }
  };

  const addToCart = async (course) => {
    if (busyId) return;
    setBusyId(course._id);
    setError("");
    setNotice("");

    try {
      await cartApi.add(course._id);
      setNotice(`Đã thêm "${course.title}" vào giỏ hàng.`);
    } catch (err) {
      setError(getErrorMessage(err, "Không thể thêm vào giỏ hàng."));
    } finally {
      setBusyId("");
    }
  };

  return (
    <div className="shopping-page cgn-shopping-page">
      <header className="shopping-page-heading">
        <div>
          <span className="shopping-eyebrow">
            <Heart size={15} /> KHÔNG GIAN HỌC TẬP
          </span>
          <h1>Khóa học yêu thích</h1>
          <p>Lưu giữ những khóa học bạn quan tâm và quay lại bất cứ lúc nào.</p>
        </div>

        <Link to="/courses" className="cgn-shopping-outline-btn">
          <ArrowLeft size={17} /> Khám phá khóa học
        </Link>
      </header>

      <Alert type="success">{notice}</Alert>
      <Alert>{error}</Alert>

      <div className="cgn-shopping-section-title">
        <div>
          <h2>Danh sách đã lưu</h2>
          <p>{items.length} khóa học trong danh sách yêu thích</p>
        </div>
        <Heart size={21} />
      </div>

      {loading ? (
        <div className="shopping-loading">Đang tải danh sách yêu thích...</div>
      ) : items.length ? (
        <div className="shopping-course-grid">
          {items.map((course) => (
            <article className="shopping-course-card" key={course._id}>
              <div className="cgn-wishlist-cover-wrap">
                <Link to={`/courses/${course._id}`} className="shopping-course-cover">
                  {course.coverImageUrl ? (
                    <img src={course.coverImageUrl} alt={course.title} loading="lazy" />
                  ) : (
                    <div className="cgn-shopping-cover-fallback">
                      <BookOpen size={35} /> CGNdemy
                    </div>
                  )}
                </Link>
                <div className="cgn-wishlist-heart">
                  <FavoriteHeart courseId={course._id} />
                </div>
              </div>

              <div className="shopping-course-body">
                <span className="cgn-shopping-card-label">KHÓA HỌC TRỰC TUYẾN</span>

                <Link to={`/courses/${course._id}`} className="shopping-item-title">
                  {course.title || "Khóa học chưa có tên"}
                </Link>

                <span className="shopping-item-instructor">
                  Giảng viên: {course.instructor?.fullName || "CGNdemy"}
                </span>

                <strong className="shopping-course-price">
                  {formatPrice(course.price)}
                </strong>

                <div className="shopping-course-actions">
                  {Number(course.price) > 0 ? (
                    <button
                      type="button"
                      className="cgn-shopping-primary-btn"
                      disabled={Boolean(busyId)}
                      onClick={() => addToCart(course)}
                    >
                      <ShoppingCart size={16} />
                      {busyId === course._id ? "Đang thêm..." : "Thêm vào giỏ"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="cgn-shopping-primary-btn"
                      onClick={() => navigate(`/courses/${course._id}`)}
                    >
                      Xem khóa học <ArrowRight size={16} />
                    </button>
                  )}

                  <button
                    type="button"
                    className="cgn-shopping-remove-btn"
                    disabled={Boolean(busyId)}
                    onClick={() => removeItem(course._id)}
                    aria-label={`Bỏ yêu thích ${course.title}`}
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="shopping-empty">
          <div className="cgn-shopping-empty-icon"><Heart size={35} /></div>
          <h2>Chưa có khóa học yêu thích</h2>
          <p>Nhấn vào biểu tượng trái tim trên các khóa học để lưu lại tại đây.</p>
          <Link to="/courses" className="cgn-shopping-primary-btn">
            Khám phá khóa học <ArrowRight size={16} />
          </Link>
        </div>
      )}
    </div>
  );
}
