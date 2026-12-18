
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft, ArrowRight, BookOpen, CreditCard, ShoppingBag,
  ShoppingCart, Trash2, ShieldCheck
} from "lucide-react";
import { getErrorMessage } from "../api/client";
import { cartApi, orderApi } from "../api/services";
import Alert from "../components/Alert";
import { formatPrice } from "../utils/constants";
import "./ShoppingPages.css";

const EMPTY_CART = { items: [], totalItems: 0, totalAmount: 0 };

export default function CartPage() {
  const navigate = useNavigate();
  const checkoutKeyRef = useRef("");

  const [cart, setCart] = useState(EMPTY_CART);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadCart = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await cartApi.get();
      setCart(response.data || EMPTY_CART);
    } catch (err) {
      setError(getErrorMessage(err, "Không thể tải giỏ hàng."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadCart(); }, [loadCart]);

  const removeItem = async (id) => {
    if (busyId || checkoutBusy) return;
    setBusyId(id);
    setError("");
    setNotice("");

    try {
      const response = await cartApi.remove(id);
      setCart(response.data || EMPTY_CART);
      setNotice("Đã xóa khóa học khỏi giỏ hàng.");
    } catch (err) {
      setError(getErrorMessage(err, "Không thể xóa khóa học."));
    } finally {
      setBusyId("");
    }
  };

  const clearCart = async () => {
    if (busyId || checkoutBusy) return;
    if (!window.confirm("Bạn muốn xóa toàn bộ khóa học khỏi giỏ hàng?")) return;

    setBusyId("all");
    setError("");
    setNotice("");

    try {
      const response = await cartApi.clear();
      setCart(response.data || EMPTY_CART);
      setNotice("Đã làm trống giỏ hàng.");
    } catch (err) {
      setError(getErrorMessage(err, "Không thể làm trống giỏ hàng."));
    } finally {
      setBusyId("");
    }
  };

  const checkout = async () => {
    if (checkoutBusy || busyId || !cart.items.length) return;

    setCheckoutBusy(true);
    setError("");
    setNotice("");

    try {
      if (!checkoutKeyRef.current) {
        checkoutKeyRef.current =
          globalThis.crypto?.randomUUID?.() ||
          `checkout-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      }

      const response = await orderApi.createFromCart(checkoutKeyRef.current);
      const order = response.data;
      checkoutKeyRef.current = "";

      navigate(`/orders/${order._id}`, { state: { created: true } });
    } catch (err) {
      setError(getErrorMessage(err, "Không thể tạo đơn hàng."));
      await loadCart();
    } finally {
      setCheckoutBusy(false);
    }
  };

  const items = Array.isArray(cart.items) ? cart.items : [];

  return (
    <div className="shopping-page cgn-shopping-page">
      <header className="shopping-page-heading">
        <div>
          <span className="shopping-eyebrow">
            <ShoppingCart size={15} /> KHÔNG GIAN HỌC TẬP
          </span>
          <h1>Giỏ hàng của tôi</h1>
          <p>Kiểm tra các khóa học trước khi tạo đơn hàng.</p>
        </div>

        <Link to="/courses" className="cgn-shopping-outline-btn">
          <ArrowLeft size={17} /> Tiếp tục khám phá
        </Link>
      </header>

      <Alert type="success">{notice}</Alert>
      <Alert>{error}</Alert>

      {loading ? (
        <div className="shopping-loading">Đang tải giỏ hàng...</div>
      ) : items.length ? (
        <div className="shopping-layout">
          <section className="shopping-list">
            <div className="cgn-shopping-list-heading">
              <div>
                <h2>Khóa học đã chọn</h2>
                <p>{cart.totalItems ?? items.length} khóa học trong giỏ</p>
              </div>
              <button
                type="button"
                className="shopping-clear"
                disabled={Boolean(busyId) || checkoutBusy}
                onClick={clearCart}
              >
                <Trash2 size={16} /> Xóa tất cả
              </button>
            </div>

            {items.map(({ course, addedAt }) => {
              if (!course?._id) return null;

              return (
                <article className="shopping-item" key={course._id}>
                  <Link to={`/courses/${course._id}`} className="shopping-item-cover">
                    {course.coverImageUrl ? (
                      <img src={course.coverImageUrl} alt={course.title} />
                    ) : (
                      <BookOpen size={31} />
                    )}
                  </Link>

                  <div className="shopping-item-main">
                    <span className="cgn-shopping-card-label">KHÓA HỌC TRỰC TUYẾN</span>

                    <Link to={`/courses/${course._id}`} className="shopping-item-title">
                      {course.title}
                    </Link>

                    <span className="shopping-item-instructor">
                      Giảng viên: {course.instructor?.fullName || "CGNdemy"}
                    </span>

                    <small>
                      Thêm vào giỏ: {addedAt
                        ? new Date(addedAt).toLocaleDateString("vi-VN")
                        : "—"}
                    </small>
                  </div>

                  <div className="shopping-item-actions">
                    <strong>{formatPrice(course.price)}</strong>
                    <button
                      type="button"
                      className="shopping-remove"
                      disabled={Boolean(busyId) || checkoutBusy}
                      onClick={() => removeItem(course._id)}
                    >
                      <Trash2 size={15} />
                      {busyId === course._id ? "Đang xóa..." : "Xóa"}
                    </button>
                  </div>
                </article>
              );
            })}
          </section>

          <aside className="shopping-summary">
            <div className="cgn-shopping-summary-heading">
              <ShoppingBag size={21} />
              <h2>Tóm tắt đơn hàng</h2>
            </div>

            <div>
              <span>Số khóa học</span>
              <strong>{cart.totalItems ?? items.length}</strong>
            </div>

            <div className="shopping-total">
              <span>Tổng thanh toán</span>
              <strong>{formatPrice(cart.totalAmount)}</strong>
            </div>

            <button
              type="button"
              className="cgn-shopping-primary-btn shopping-checkout"
              disabled={checkoutBusy || Boolean(busyId)}
              onClick={checkout}
            >
              <CreditCard size={18} />
              {checkoutBusy ? "Đang tạo đơn hàng..." : "Tiến hành đặt hàng"}
              {!checkoutBusy && <ArrowRight size={17} />}
            </button>

            <div className="cgn-shopping-summary-note">
              <ShieldCheck size={18} />
              <span>
                Đơn hàng sẽ được tạo trước khi bạn lựa chọn thanh toán
                an toàn qua PayOS.
              </span>
            </div>
          </aside>
        </div>
      ) : (
        <div className="shopping-empty">
          <div className="cgn-shopping-empty-icon"><ShoppingCart size={35} /></div>
          <h2>Giỏ hàng đang trống</h2>
          <p>Bạn chưa thêm khóa học nào. Khám phá những khóa học phù hợp để bắt đầu.</p>
          <Link to="/courses" className="cgn-shopping-primary-btn">
            Khám phá khóa học <ArrowRight size={16} />
          </Link>
        </div>
      )}
    </div>
  );
}
