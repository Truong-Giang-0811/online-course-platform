import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getErrorMessage } from "../api/client";
import { cartApi, orderApi } from "../api/services";
import Alert from "../components/Alert";
import { formatPrice } from "../utils/constants";
import "./ShoppingPages.css";

export default function CartPage() {
  const [cart, setCart] = useState({ items: [], totalItems: 0, totalAmount: 0 });
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const checkoutKeyRef = useRef("");
  const navigate = useNavigate();

  const loadCart = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await cartApi.get();
      setCart(response.data || { items: [], totalItems: 0, totalAmount: 0 });
    } catch (err) {
      setError(getErrorMessage(err, "Không thể tải giỏ hàng."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadCart(); }, [loadCart]);

  const removeItem = async (courseId) => {
    setBusyId(courseId);
    setError("");
    setNotice("");
    try {
      const response = await cartApi.remove(courseId);
      setCart(response.data || { items: [], totalItems: 0, totalAmount: 0 });
      setNotice("Đã xóa khóa học khỏi giỏ hàng.");
    } catch (err) { setError(getErrorMessage(err)); }
    finally { setBusyId(""); }
  };

  const checkout = async () => {
    setCheckoutBusy(true);
    setError("");
    try {
      if (!checkoutKeyRef.current) {
        checkoutKeyRef.current = globalThis.crypto?.randomUUID?.() || `checkout-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      }
      const response = await orderApi.createFromCart(checkoutKeyRef.current);
      const order = response.data;
      checkoutKeyRef.current = "";
      navigate(`/orders/${order._id}`, { state: { created: true } });
    } catch (err) {
      setError(getErrorMessage(err, "Không thể tạo đơn hàng."));
      await loadCart();
    } finally { setCheckoutBusy(false); }
  };

  const clearCart = async () => {
    if (!window.confirm("Bạn có chắc muốn xóa toàn bộ khóa học khỏi giỏ hàng?")) return;
    setBusyId("all");
    try {
      const response = await cartApi.clear();
      setCart(response.data || { items: [], totalItems: 0, totalAmount: 0 });
      setNotice("Đã làm trống giỏ hàng.");
    } catch (err) { setError(getErrorMessage(err)); }
    finally { setBusyId(""); }
  };

  return (
    <div className="shopping-page">
      <div className="shopping-page-heading">
        <div><span className="shopping-eyebrow">ORBITLEARN / SHOPPING</span><h1>Giỏ hàng</h1><p>Kiểm tra các khóa học bạn muốn đăng ký.</p></div>
        <Link className="btn" to="/courses">← Tiếp tục khám phá</Link>
      </div>
      <Alert type="success">{notice}</Alert><Alert>{error}</Alert>
      {loading ? <div className="shopping-loading">Đang tải giỏ hàng...</div> : cart.items.length ? (
        <div className="shopping-layout">
          <section className="shopping-list">
            {cart.items.map(({ course, addedAt }) => (
              <article className="shopping-item" key={course._id}>
                <Link to={`/courses/${course._id}`} className="shopping-item-cover">
                  {course.coverImageUrl ? <img src={course.coverImageUrl} alt={course.title} /> : <span>O</span>}
                </Link>
                <div className="shopping-item-main">
                  <Link to={`/courses/${course._id}`} className="shopping-item-title">{course.title}</Link>
                  <span className="shopping-item-instructor">{course.instructor?.fullName || "Giảng viên OrbitLearn"}</span>
                  <small>Thêm ngày {addedAt ? new Date(addedAt).toLocaleDateString("vi-VN") : "—"}</small>
                </div>
                <div className="shopping-item-actions">
                  <strong>{formatPrice(course.price)}</strong>
                  <button className="shopping-remove" disabled={Boolean(busyId)} onClick={() => removeItem(course._id)}>Xóa</button>
                </div>
              </article>
            ))}
            <button className="shopping-clear" disabled={Boolean(busyId)} onClick={clearCart}>Xóa toàn bộ giỏ hàng</button>
          </section>
          <aside className="shopping-summary">
            <h2>Tóm tắt đơn hàng</h2>
            <div><span>Số khóa học</span><strong>{cart.totalItems}</strong></div>
            <div className="shopping-total"><span>Tạm tính</span><strong>{formatPrice(cart.totalAmount)}</strong></div>
            <button className="btn btn-primary shopping-checkout" disabled={checkoutBusy || Boolean(busyId)} onClick={checkout}>{checkoutBusy ? "Đang tạo đơn..." : "Tạo đơn hàng"}</button>
            <p>Đơn hàng được tạo với trạng thái chờ thanh toán. Cổng thanh toán trực tuyến sẽ được tích hợp ở Phase 11.</p>
          </aside>
        </div>
      ) : (
        <div className="shopping-empty"><span>▱</span><h2>Giỏ hàng đang trống</h2><p>Thêm khóa học có phí từ Marketplace để lưu lại trước khi thanh toán.</p><button className="btn btn-primary" onClick={() => navigate("/courses")}>Khám phá khóa học</button></div>
      )}
    </div>
  );
}
