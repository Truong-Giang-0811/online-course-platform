import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getErrorMessage } from "../api/client";
import { cartApi, wishlistApi } from "../api/services";
import Alert from "../components/Alert";
import { formatPrice } from "../utils/constants";
import "./ShoppingPages.css";

export default function WishlistPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const navigate = useNavigate();

  const loadWishlist = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await wishlistApi.get();
      setItems(response.data?.items || []);
    } catch (err) { setError(getErrorMessage(err, "Không thể tải danh sách yêu thích.")); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { loadWishlist(); }, [loadWishlist]);

  const removeItem = async (courseId) => {
    setBusyId(courseId);
    try {
      const response = await wishlistApi.remove(courseId);
      setItems(response.data?.items || []);
      setNotice("Đã xóa khóa học khỏi danh sách yêu thích.");
      setError("");
    } catch (err) { setError(getErrorMessage(err)); }
    finally { setBusyId(""); }
  };

  const addToCart = async (course) => {
    setBusyId(course._id);
    setError("");
    setNotice("");
    try {
      await cartApi.add(course._id);
      setNotice(`Đã thêm “${course.title}” vào giỏ hàng.`);
    } catch (err) { setError(getErrorMessage(err)); }
    finally { setBusyId(""); }
  };

  return (
    <div className="shopping-page">
      <div className="shopping-page-heading">
        <div><span className="shopping-eyebrow">ORBITLEARN / SAVED COURSES</span><h1>Khóa học yêu thích</h1><p>Lưu những khóa học bạn muốn xem lại sau.</p></div>
        <Link className="btn" to="/courses">← Tiếp tục khám phá</Link>
      </div>
      <Alert type="success">{notice}</Alert><Alert>{error}</Alert>
      {loading ? <div className="shopping-loading">Đang tải danh sách yêu thích...</div> : items.length ? (
        <div className="shopping-course-grid">
          {items.map((course) => (
            <article className="shopping-course-card" key={course._id}>
              <Link to={`/courses/${course._id}`} className="shopping-course-cover">
                {course.coverImageUrl ? <img src={course.coverImageUrl} alt={course.title} /> : <span>O</span>}
              </Link>
              <div className="shopping-course-body">
                <Link to={`/courses/${course._id}`} className="shopping-item-title">{course.title}</Link>
                <span className="shopping-item-instructor">{course.instructor?.fullName || "Giảng viên OrbitLearn"}</span>
                <strong className="shopping-course-price">{formatPrice(course.price)}</strong>
                <div className="shopping-course-actions">
                  {Number(course.price) > 0
                    ? <button className="btn btn-primary" disabled={Boolean(busyId)} onClick={() => addToCart(course)}>Thêm vào giỏ</button>
                    : <button className="btn btn-primary" onClick={() => navigate(`/courses/${course._id}`)}>Đăng ký miễn phí</button>}
                  <button className="btn" disabled={Boolean(busyId)} onClick={() => removeItem(course._id)}>Bỏ yêu thích</button>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="shopping-empty"><span>♡</span><h2>Chưa có khóa học yêu thích</h2><p>Nhấn “Yêu thích” trên thẻ khóa học để lưu lại danh sách của bạn.</p><button className="btn btn-primary" onClick={() => navigate("/courses")}>Khám phá khóa học</button></div>
      )}
    </div>
  );
}
