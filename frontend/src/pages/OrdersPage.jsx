
import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft, ArrowRight, BookOpen, CalendarDays, CreditCard,
  PackageCheck, ReceiptText, ShoppingBag, XCircle
} from "lucide-react";
import { getErrorMessage } from "../api/client";
import { orderApi, paymentApi } from "../api/services";
import Alert from "../components/Alert";
import Pagination from "../components/Pagination";
import { formatPrice } from "../utils/constants";
import "./OrderPages.css";

const STATUS = {
  pending: ["Chờ thanh toán", "pending"],
  paid: ["Đã thanh toán", "paid"],
  cancelled: ["Đã hủy", "cancelled"],
  refunded: ["Đã hoàn tiền", "refunded"],
};

const dateTime = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("vi-VN");
};

export default function OrdersPage() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const [orders, setOrders] = useState([]);
  const [order, setOrder] = useState(null);
  const [pagination, setPagination] = useState({
    page: 1, totalPages: 1, total: 0,
  });
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(
    location.state?.created
      ? "Đơn hàng đã được tạo. Bạn có thể thanh toán qua PayOS."
      : ""
  );

  const loadList = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await orderApi.mine({
        page, limit: 10, ...(status ? { status } : {}),
      });
      setOrders(Array.isArray(response.data) ? response.data : []);
      setPagination(response.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      setError(getErrorMessage(err, "Không thể tải lịch sử mua hàng."));
    } finally {
      setLoading(false);
    }
  }, [page, status]);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await orderApi.getMine(id);
      setOrder(response.data);
      if (response.data?.status === "pending") {
        try {
          const paymentStatus = await paymentApi.getStatus(id);
          if (paymentStatus.data?.order?.status === "paid") {
            const refreshed = await orderApi.getMine(id);
            setOrder(refreshed.data);
          }
        } catch (err) {
          setError(getErrorMessage(err, "Chưa thể kiểm tra trạng thái thanh toán. Vui lòng thử lại."));
        }
      }
    } catch (err) {
      setError(getErrorMessage(err, "Không thể tải chi tiết đơn hàng."));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (id) loadDetail();
    else loadList();
  }, [id, loadDetail, loadList]);

  const payNow = async () => {
    if (!order?._id || paymentBusy || busy) return;

    setPaymentBusy(true);
    setError("");
    setNotice("");

    try {
      const response = await paymentApi.createCheckout(order._id);
      if (response.data?.status === "paid") {
        navigate(`/payment/result?orderId=${encodeURIComponent(order._id)}`, { replace: true });
        return;
      }
      const url = response?.data?.checkoutUrl;
      if (!url) throw new Error("Backend không trả về đường dẫn thanh toán.");

      let parsed;
      try {
        parsed = new URL(url);
      } catch {
        throw new Error("Đường dẫn PayOS không hợp lệ.");
      }

      if (
        parsed.protocol !== "https:" ||
        !(parsed.hostname === "payos.vn" || parsed.hostname.endsWith(".payos.vn"))
      ) {
        throw new Error("Đường dẫn thanh toán không thuộc PayOS.");
      }

      window.location.assign(parsed.toString());
    } catch (err) {
      setError(getErrorMessage(err, "Không thể chuyển đến PayOS."));
      setPaymentBusy(false);
    }
  };

  const cancel = async () => {
    if (!order || busy) return;
    if (!window.confirm("Bạn có chắc muốn hủy đơn hàng này?")) return;

    setBusy(true);
    setError("");
    setNotice("");

    try {
      const response = await orderApi.cancelMine(order._id);
      setOrder(response.data);
      setNotice("Đã hủy đơn hàng.");
    } catch (err) {
      const message = getErrorMessage(err, "Không thể hủy đơn hàng.");
      await loadDetail();
      setError(message);
    } finally {
      setBusy(false);
    }
  };

  if (id) {
    return (
      <div className="orders-page cgn-orders-page">
        <header className="orders-heading">
          <div>
            <span className="shopping-eyebrow">
              <ReceiptText size={15} /> LỊCH SỬ MUA HÀNG
            </span>
            <h1>Chi tiết đơn hàng</h1>
            <p>Kiểm tra khóa học, trạng thái và thông tin thanh toán.</p>
          </div>
          <Link className="cgn-orders-back" to="/orders">
            <ArrowLeft size={17} /> Danh sách đơn hàng
          </Link>
        </header>

        <Alert type="success">{notice}</Alert>
        <Alert>{error}</Alert>

        {loading ? (
          <div className="shopping-loading">Đang tải đơn hàng...</div>
        ) : order ? (
          <section className="order-detail-card">
            <div className="order-detail-top">
              <div>
                <small>MÃ ĐƠN HÀNG</small>
                <h2>#{order._id}</h2>
                <span><CalendarDays size={14} /> {dateTime(order.createdAt)}</span>
              </div>
              <span className={`order-status ${STATUS[order.status]?.[1] || ""}`}>
                {STATUS[order.status]?.[0] || order.status}
              </span>
            </div>

            <div className="cgn-order-detail-heading">
              <BookOpen size={19} />
              <h3>Khóa học đã đặt</h3>
            </div>

            <div className="order-course-list">
              {order.items?.map((item, index) => (
                <article
                  className="order-course"
                  key={`${item.course?._id || item.course || index}-${index}`}
                >
                  <div className="order-course-thumb">
                    {item.course?.coverImageUrl ? (
                      <img src={item.course.coverImageUrl} alt="" />
                    ) : (
                      <BookOpen size={23} />
                    )}
                  </div>
                  <div className="order-course-name">
                    <strong>{item.courseTitle}</strong>
                    <small>Khóa học trực tuyến · CGNdemy</small>
                  </div>
                  <strong>{formatPrice(item.price)}</strong>
                </article>
              ))}
            </div>

            <div className="order-total">
              <span>Tổng thanh toán</span>
              <strong>{formatPrice(order.totalAmount)}</strong>
            </div>

            <div className="order-detail-note">
              {order.status === "pending"
                ? "Đơn hàng đang chờ thanh toán. Bạn có thể tiếp tục thanh toán an toàn qua PayOS."
                : order.status === "paid"
                  ? "Thanh toán đã được xác nhận. Bạn có thể truy cập các khóa học đã mua."
                  : order.status === "refunded"
                    ? "Đơn hàng đã được hoàn tiền."
                    : "Đơn hàng này đã bị hủy."}
            </div>

            {order.status === "pending" && (
              <div className="order-detail-actions">
                <button
                  type="button"
                  className="cgn-orders-primary"
                  disabled={paymentBusy || busy}
                  onClick={payNow}
                >
                  <CreditCard size={18} />
                  {paymentBusy ? "Đang kết nối PayOS..." : "Thanh toán qua PayOS"}
                </button>
                <button
                  type="button"
                  className="cgn-orders-danger"
                  disabled={busy || paymentBusy}
                  onClick={cancel}
                >
                  <XCircle size={17} />
                  {busy ? "Đang xử lý..." : "Hủy đơn hàng"}
                </button>
              </div>
            )}
          </section>
        ) : null}
      </div>
    );
  }

  return (
    <div className="orders-page cgn-orders-page">
      <header className="orders-heading">
        <div>
          <span className="shopping-eyebrow">
            <ShoppingBag size={15} /> KHÔNG GIAN HỌC TẬP
          </span>
          <h1>Lịch sử mua hàng</h1>
          <p>Quản lý đơn hàng và theo dõi trạng thái thanh toán khóa học.</p>
        </div>
        <Link to="/courses" className="cgn-orders-back">
          <ArrowLeft size={17} /> Khám phá khóa học
        </Link>
      </header>

      <Alert type="success">{notice}</Alert>
      <Alert>{error}</Alert>

      <div className="orders-toolbar">
        <div className="cgn-orders-toolbar-title">
          <ReceiptText size={20} />
          <div>
            <strong>Danh sách đơn hàng</strong>
            <small>{pagination.total || 0} đơn hàng</small>
          </div>
        </div>

        <label className="cgn-orders-filter">
          Trạng thái
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="pending">Chờ thanh toán</option>
            <option value="paid">Đã thanh toán</option>
            <option value="cancelled">Đã hủy</option>
          </select>
        </label>
      </div>

      {loading ? (
        <div className="shopping-loading">Đang tải lịch sử mua hàng...</div>
      ) : orders.length ? (
        <>
          <div className="orders-table-wrap">
            <table className="orders-table">
              <thead>
                <tr>
                  <th>Mã đơn</th>
                  <th>Ngày tạo</th>
                  <th>Khóa học</th>
                  <th>Tổng tiền</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((item) => (
                  <tr key={item._id}>
                    <td><strong>#{item._id.slice(-8).toUpperCase()}</strong></td>
                    <td>{dateTime(item.createdAt)}</td>
                    <td>{item.items?.length || 0} khóa học</td>
                    <td><strong>{formatPrice(item.totalAmount)}</strong></td>
                    <td>
                      <span className={`order-status ${STATUS[item.status]?.[1] || ""}`}>
                        {STATUS[item.status]?.[0] || item.status}
                      </span>
                    </td>
                    <td>
                      <Link className="order-view-link" to={`/orders/${item._id}`}>
                        Xem chi tiết <ArrowRight size={15} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Pagination pagination={pagination} onChange={setPage} />
        </>
      ) : (
        <div className="shopping-empty cgn-orders-empty">
          <div className="cgn-shopping-empty-icon">
            <PackageCheck size={34} />
          </div>
          <h2>Chưa có đơn hàng nào</h2>
          <p>Các khóa học được đặt mua từ giỏ hàng sẽ hiển thị tại đây.</p>
          <button
            type="button"
            className="cgn-orders-primary"
            onClick={() => navigate("/cart")}
          >
            <ShoppingBag size={17} /> Xem giỏ hàng <ArrowRight size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
