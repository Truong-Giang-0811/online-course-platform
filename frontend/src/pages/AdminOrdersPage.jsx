import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ShoppingBag, ReceiptText, Clock3, CheckCircle2, Wallet, Search, RefreshCw, RotateCcw, Eye, X, Copy, ArrowLeft, BookOpen, UserRound, CalendarDays, Ban, Info } from "lucide-react";
import { getErrorMessage } from "../api/client";
import { orderApi } from "../api/services";
import Alert from "../components/Alert";
import Pagination from "../components/Pagination";
import { formatPrice } from "../utils/constants";
import "./AdminOrdersPage.css";

const STATUS_LABELS = {
  pending: "Chờ thanh toán",
  paid: "Đã thanh toán",
  cancelled: "Đã hủy",
  refunded: "Đã hoàn tiền",
};

const EMPTY_STATS = { totalOrders: 0, pendingOrders: 0, paidOrders: 0, cancelledOrders: 0, paidRevenue: 0 };
const PAGE_SIZE = 10;

const dateTime = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("vi-VN");
};

function OrderStatus({ status }) {
  return (
    <span className={`cgn-ao-status status-${status}`}>
      <i /> {STATUS_LABELS[status] || status || "Không xác định"}
    </span>
  );
}

function CustomerAvatar({ user }) {
  return (
    <div className="cgn-ao-avatar">
      {(user?.fullName || "K").trim().charAt(0).toUpperCase() || "K"}
    </div>
  );
}

function CourseThumbnail({ course }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => { setFailed(false); }, [course?.coverImageUrl]);

  return (
    <div className="cgn-ao-course-thumb">
      {course?.coverImageUrl && !failed ? (
        <img src={course.coverImageUrl} alt="" onError={() => setFailed(true)} />
      ) : <BookOpen size={25} />}
    </div>
  );
}

export default function AdminOrdersPage() {
  const { id } = useParams();

  const [orders, setOrders] = useState([]);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [pagination, setPagination] = useState(null);

  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");

  const [loading, setLoading] = useState(true);
  const [statsLoading, setStatsLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [error, setError] = useState("");
  const [statsError, setStatsError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");

  const actionLock = useRef(false);

  const hasFilters = Boolean(searchInput || search || status || page !== 1);
  const reload = () => setReloadKey((value) => value + 1);

  // LOAD ORDER LIST
  useEffect(() => {
    if (id) return;

    let cancelled = false;

    async function loadOrders() {
      setLoading(true);
      setError("");

      try {
        const params = {
          page,
          limit: PAGE_SIZE,
          ...(status ? { status } : {}),
          ...(search ? { search } : {}),
        };

        const result = await orderApi.list(params);

        if (cancelled) return;

        const totalPages = Math.max(1, result.pagination?.totalPages || 1);

        if (page > totalPages) {
          setPage(totalPages);
          return;
        }

        setOrders(Array.isArray(result.data) ? result.data : []);
        setPagination(result.pagination || null);
      } catch (err) {
        if (cancelled) return;

        setOrders([]);
        setPagination(null);
        setError(getErrorMessage(err, "Không thể tải danh sách đơn hàng."));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadOrders();

    return () => { cancelled = true; };
  }, [id, page, status, search, reloadKey]);

  // LOAD STATISTICS
  useEffect(() => {
    if (id) return;

    let cancelled = false;

    async function loadStats() {
      setStatsLoading(true);
      setStatsError("");

      try {
        const result = await orderApi.stats();

        if (!cancelled) setStats({ ...EMPTY_STATS, ...(result.data || {}) });
      } catch (err) {
        if (!cancelled) setStatsError(getErrorMessage(err, "Không thể tải thống kê đơn hàng."));
      } finally {
        if (!cancelled) setStatsLoading(false);
      }
    }

    loadStats();

    return () => { cancelled = true; };
  }, [id, reloadKey]);

  // LOAD ORDER DETAIL
  useEffect(() => {
    if (!id) return;

    let cancelled = false;

    async function loadDetail() {
      setLoading(true);
      setSelectedOrder(null);
      setError("");

      try {
        const result = await orderApi.get(id);

        if (cancelled) return;
        if (!result.data) throw new Error("Không tìm thấy đơn hàng.");

        setSelectedOrder(result.data);
      } catch (err) {
        if (!cancelled) setError(getErrorMessage(err, "Không thể tải chi tiết đơn hàng."));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadDetail();

    return () => { cancelled = true; };
  }, [id, reloadKey]);

  // SEARCH AND FILTER
  const handleSearch = (event) => {
    event.preventDefault();

    setSearch(searchInput.trim().replace(/^#/, ""));
    setPage(1);
  };

  const changeStatus = (value) => {
    setStatus(value);
    setPage(1);
  };

  const clearSearch = () => {
    setSearchInput("");
    setSearch("");
    setPage(1);
  };

  const resetFilters = () => {
    setSearchInput("");
    setSearch("");
    setStatus("");
    setPage(1);
  };

  // COPY ORDER ID
  const copyOrderId = async (orderId) => {
    try {
      await navigator.clipboard.writeText(orderId);
      setActionError("");
      setNotice("Đã sao chép mã đơn hàng.");
    } catch {
      setActionError("Không thể sao chép tự động. Bạn có thể chọn và sao chép mã đơn hàng trong phần chi tiết.");
    }
  };

  // CANCEL PENDING ORDER
  const cancelOrder = async (order) => {
    if (actionLock.current || order.status !== "pending") return;

    if (!window.confirm(`Bạn có chắc chắn muốn hủy đơn hàng #${order._id.slice(-8).toUpperCase()} không?\n\nĐơn hàng đang chờ thanh toán sẽ không thể tiếp tục thanh toán qua luồng hiện tại.`)) return;

    actionLock.current = true;
    setBusyId(order._id);
    setActionError("");
    setNotice("");

    try {
      const result = await orderApi.cancel(order._id);

      setNotice(result.message || "Đã hủy đơn hàng thành công.");
      reload();
    } catch (err) {
      setActionError(getErrorMessage(err, "Không thể hủy đơn hàng."));
      reload();
    } finally {
      actionLock.current = false;
      setBusyId("");
    }
  };

  const statCards = [
    { label: "Tổng đơn hàng", value: Number(stats.totalOrders || 0).toLocaleString("vi-VN"), description: "Tất cả đơn hàng trong hệ thống", icon: ShoppingBag, color: "purple", filter: "" },
    { label: "Chờ thanh toán", value: Number(stats.pendingOrders || 0).toLocaleString("vi-VN"), description: "Đơn hàng chưa hoàn tất thanh toán", icon: Clock3, color: "orange", filter: "pending" },
    { label: "Đã thanh toán", value: Number(stats.paidOrders || 0).toLocaleString("vi-VN"), description: "Đơn hàng đã thanh toán thành công", icon: CheckCircle2, color: "green", filter: "paid" },
    { label: "Doanh thu đã thanh toán", value: formatPrice(stats.paidRevenue || 0), description: "Tổng giá trị đơn đã thanh toán", icon: Wallet, color: "blue", filter: null },
  ];

  // ORDER DETAIL PAGE
  if (id) {
    const order = selectedOrder?._id === id ? selectedOrder : null;

    return (
      <div className="cgn-admin-orders">

        <div className="cgn-ao-breadcrumb">
          <Link to="/manage-orders"><ArrowLeft size={16} /> Quản lý đơn hàng</Link>
          <span>/</span>
          <strong>Chi tiết đơn hàng</strong>
        </div>

        <header className="cgn-ao-header">
          <div>
            <span className="cgn-ao-eyebrow"><ReceiptText size={15} /> QUẢN TRỊ HỆ THỐNG</span>
            <h1>Chi tiết đơn hàng</h1>
            <p>Theo dõi thông tin khách hàng, khóa học và trạng thái đơn hàng.</p>
          </div>

          <Link className="cgn-ao-secondary" to="/manage-orders"><ArrowLeft size={16} /> Quay lại danh sách</Link>
        </header>

        <Alert>{error}</Alert>
        <Alert>{actionError}</Alert>
        <Alert type="success">{notice}</Alert>

        {loading ? (
          <div className="cgn-ao-empty cgn-ao-card">
            <RefreshCw size={30} className="cgn-ao-spin" />
            <h3>Đang tải chi tiết đơn hàng...</h3>
          </div>
        ) : error || !order ? (
          <div className="cgn-ao-empty cgn-ao-card">
            <ReceiptText size={30} />
            <h3>Không thể tải đơn hàng</h3>
            <button type="button" className="cgn-ao-secondary" onClick={reload}><RefreshCw size={15} /> Thử lại</button>
          </div>
        ) : (
          <>
            <section className="cgn-ao-detail-banner">
              <div className="cgn-ao-detail-banner-info">
                <span>MÃ ĐƠN HÀNG</span>

                <div className="cgn-ao-detail-id">
                  <h2>#{order._id.slice(-8).toUpperCase()}</h2>
                  <button type="button" className="cgn-ao-icon-button" title="Sao chép mã đơn hàng" aria-label="Sao chép mã đơn hàng" onClick={() => copyOrderId(order._id)}><Copy size={16} /></button>
                </div>

                <code>{order._id}</code>
              </div>

              <OrderStatus status={order.status} />
            </section>

            <div className="cgn-ao-detail-grid">
              <main className="cgn-ao-detail-main">

                {/* CUSTOMER */}
                <section className="cgn-ao-card">
                  <div className="cgn-ao-card-heading">
                    <span className="cgn-ao-section-icon"><UserRound size={20} /></span>
                    <div>
                      <h2>Thông tin khách hàng</h2>
                      <p>Học viên thực hiện đơn hàng.</p>
                    </div>
                  </div>

                  <div className="cgn-ao-customer large">
                    <CustomerAvatar user={order.user} />
                    <div>
                      <strong>{order.user?.fullName || "Người dùng"}</strong>
                      <small>{order.user?.email || "—"}</small>
                    </div>
                  </div>
                </section>

                {/* COURSES */}
                <section className="cgn-ao-card">
                  <div className="cgn-ao-card-heading">
                    <span className="cgn-ao-section-icon"><BookOpen size={20} /></span>
                    <div>
                      <h2>Khóa học trong đơn hàng</h2>
                      <p>Giá được ghi nhận tại thời điểm tạo đơn hàng.</p>
                    </div>
                    <span className="cgn-ao-total">{order.items?.length || 0} khóa học</span>
                  </div>

                  <div className="cgn-ao-course-list">
                    {(order.items || []).map((item, index) => (
                      <article className="cgn-ao-course-item" key={`${item.course?._id || item.course || "course"}-${index}`}>
                        <CourseThumbnail course={item.course} />

                        <div className="cgn-ao-course-info">
                          <strong>{item.courseTitle || item.course?.title || "Khóa học"}</strong>
                          <small>Khóa học trực tuyến</small>
                        </div>

                        <strong className="cgn-ao-course-price">{formatPrice(item.price)}</strong>
                      </article>
                    ))}

                    {!order.items?.length && <p className="cgn-ao-muted">Không có thông tin khóa học.</p>}
                  </div>

                  <div className="cgn-ao-detail-total">
                    <span>Tổng giá trị đơn hàng</span>
                    <strong>{formatPrice(order.totalAmount)}</strong>
                  </div>
                </section>
              </main>

              <aside className="cgn-ao-detail-aside">

                {/* ORDER INFORMATION */}
                <section className="cgn-ao-card">
                  <div className="cgn-ao-card-heading">
                    <span className="cgn-ao-section-icon"><ReceiptText size={20} /></span>
                    <div>
                      <h2>Thông tin đơn hàng</h2>
                      <p>Trạng thái và thời gian xử lý.</p>
                    </div>
                  </div>

                  <dl className="cgn-ao-information">
                    <div><dt>Trạng thái</dt><dd><OrderStatus status={order.status} /></dd></div>
                    <div><dt><CalendarDays size={14} /> Ngày tạo đơn</dt><dd>{dateTime(order.createdAt)}</dd></div>
                    <div><dt>Ngày thanh toán</dt><dd>{dateTime(order.paidAt)}</dd></div>

                    {order.status === "cancelled" && (
                      <div><dt>Ngày hủy đơn</dt><dd>{dateTime(order.cancelledAt)}</dd></div>
                    )}

                    <div><dt>Cập nhật gần nhất</dt><dd>{dateTime(order.updatedAt)}</dd></div>
                    <div><dt>Đơn vị tiền tệ</dt><dd>{order.currency || "VND"}</dd></div>
                    <div><dt>Số khóa học</dt><dd>{order.items?.length || 0}</dd></div>
                  </dl>

                  {order.status === "pending" && (
                    <button type="button" className="cgn-ao-danger full" disabled={Boolean(busyId)} onClick={() => cancelOrder(order)}>
                      {busyId === order._id ? <RefreshCw size={16} className="cgn-ao-spin" /> : <Ban size={16} />}
                      {busyId === order._id ? "Đang xử lý..." : "Hủy đơn hàng"}
                    </button>
                  )}

                  {order.status === "paid" && (
                    <div className="cgn-ao-payment-success"><CheckCircle2 size={18} /> Đơn hàng đã thanh toán thành công.</div>
                  )}
                </section>

                <div className="cgn-ao-note">
                  <Info size={19} />
                  <p>Admin chỉ có thể hủy đơn hàng đang chờ thanh toán. Trạng thái thanh toán được cập nhật thông qua quy trình xử lý thanh toán của hệ thống.</p>
                </div>
              </aside>
            </div>
          </>
        )}
      </div>
    );
  }

  // ORDER LIST PAGE
  return (
    <div className="cgn-admin-orders">

      {/* HEADER */}
      <header className="cgn-ao-header">
        <div>
          <span className="cgn-ao-eyebrow"><ShoppingBag size={15} /> QUẢN TRỊ HỆ THỐNG</span>
          <h1>Quản lý đơn hàng</h1>
          <p>Theo dõi đơn hàng, tình trạng thanh toán và doanh thu khóa học trên CGNdemy.</p>
        </div>

        <div className="cgn-ao-header-icon"><ShoppingBag size={37} strokeWidth={1.6} /></div>
      </header>

      {/* STATISTICS */}
      <section className="cgn-ao-stats">
        {statCards.map(({ label, value, description, icon: Icon, color, filter }) => {
          const content = (
            <>
              <div className="cgn-ao-stat-top">
                <span>{label}</span>
                <div className="cgn-ao-stat-icon"><Icon size={21} /></div>
              </div>
              <strong>{statsLoading ? "..." : statsError ? "—" : value}</strong>
              <small>{description}</small>
            </>
          );

          return filter === null ? (
            <div key={label} className={`cgn-ao-stat ${color}`}>{content}</div>
          ) : (
            <button key={label} type="button" className={`cgn-ao-stat ${color} clickable ${status === filter ? "selected" : ""}`} aria-pressed={status === filter} onClick={() => changeStatus(filter)}>
              {content}
            </button>
          );
        })}
      </section>

      <Alert>{statsError}</Alert>
      <Alert>{error}</Alert>
      <Alert>{actionError}</Alert>
      <Alert type="success">{notice}</Alert>

      {/* ORDER LIST */}
      <section className="cgn-ao-list-panel">
        <div className="cgn-ao-list-heading">
          <div className="cgn-ao-list-title">
            <span className="cgn-ao-section-icon"><ReceiptText size={21} /></span>
            <div>
              <h2>Danh sách đơn hàng</h2>
              <p>Tìm kiếm và theo dõi các giao dịch mua khóa học.</p>
            </div>
          </div>

          <div className="cgn-ao-list-tools">
            <span className="cgn-ao-total">{loading || error ? "—" : pagination?.total ?? orders.length} đơn hàng</span>

            <button type="button" className="cgn-ao-icon-button" title="Làm mới" aria-label="Làm mới" disabled={loading || Boolean(busyId)} onClick={reload}>
              <RefreshCw size={17} className={loading ? "cgn-ao-spin" : ""} />
            </button>
          </div>
        </div>

        {/* FILTERS */}
        <form className="cgn-ao-filters" onSubmit={handleSearch}>
          <div className="cgn-ao-search">
            <Search size={17} />

            <input value={searchInput} maxLength={100} onChange={(event) => setSearchInput(event.target.value)} placeholder="Tìm theo tên, email, mã đơn đầy đủ..." aria-label="Tìm kiếm đơn hàng" />

            {searchInput && (
              <button type="button" aria-label="Xóa từ khóa" onClick={clearSearch}><X size={15} /></button>
            )}
          </div>

          <select value={status} onChange={(event) => changeStatus(event.target.value)} aria-label="Lọc trạng thái">
            <option value="">Tất cả trạng thái</option>
            <option value="pending">Chờ thanh toán</option>
            <option value="paid">Đã thanh toán</option>
            <option value="cancelled">Đã hủy</option>
          </select>

          <button type="submit" className="cgn-ao-primary"><Search size={15} /> Tìm kiếm</button>

          {hasFilters && (
            <button type="button" className="cgn-ao-secondary" onClick={resetFilters}><RotateCcw size={15} /> Đặt lại</button>
          )}
        </form>

        {/* TABLE */}
        {loading ? (
          <div className="cgn-ao-empty">
            <RefreshCw size={30} className="cgn-ao-spin" />
            <h3>Đang tải danh sách đơn hàng...</h3>
            <p>Hệ thống đang lấy thông tin giao dịch.</p>
          </div>
        ) : error ? (
          <div className="cgn-ao-empty">
            <RefreshCw size={30} />
            <h3>Không thể tải dữ liệu</h3>
            <p>Vui lòng thử tải lại danh sách.</p>
            <button type="button" className="cgn-ao-secondary" onClick={reload}>Thử lại</button>
          </div>
        ) : orders.length === 0 ? (
          <div className="cgn-ao-empty">
            <span className="cgn-ao-empty-icon"><ShoppingBag size={31} /></span>
            <h3>{hasFilters ? "Không tìm thấy đơn hàng phù hợp" : "Chưa có đơn hàng"}</h3>
            <p>{hasFilters ? "Hãy thử thay đổi từ khóa hoặc bộ lọc." : "Đơn hàng sẽ xuất hiện khi học viên mua khóa học."}</p>

            {hasFilters && <button type="button" className="cgn-ao-secondary" onClick={resetFilters}><RotateCcw size={15} /> Đặt lại bộ lọc</button>}
          </div>
        ) : (
          <div className="cgn-ao-table-wrap">
            <table className="cgn-ao-table">
              <thead>
                <tr>
                  <th>STT</th>
                  <th>Mã đơn hàng</th>
                  <th>Khách hàng</th>
                  <th>Ngày tạo</th>
                  <th>Số khóa học</th>
                  <th>Tổng tiền</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>

              <tbody>
                {orders.map((order, index) => (
                  <tr key={order._id}>
                    <td className="cgn-ao-muted">{(page - 1) * PAGE_SIZE + index + 1}</td>

                    <td>
                      <div className="cgn-ao-order-id">
                        <Link to={`/manage-orders/${order._id}`} title={order._id}>#{order._id.slice(-8).toUpperCase()}</Link>

                        <button type="button" className="cgn-ao-copy" aria-label="Sao chép mã đơn đầy đủ" title="Sao chép mã đơn đầy đủ" onClick={() => copyOrderId(order._id)}><Copy size={13} /></button>
                      </div>
                    </td>

                    <td>
                      <div className="cgn-ao-customer">
                        <CustomerAvatar user={order.user} />
                        <div>
                          <strong>{order.user?.fullName || "Người dùng"}</strong>
                          <small>{order.user?.email || "—"}</small>
                        </div>
                      </div>
                    </td>

                    <td className="cgn-ao-date">{dateTime(order.createdAt)}</td>
                    <td><span className="cgn-ao-count">{order.items?.length || 0} khóa</span></td>
                    <td><strong className="cgn-ao-amount">{formatPrice(order.totalAmount)}</strong></td>
                    <td><OrderStatus status={order.status} /></td>

                    <td>
                      <div className="cgn-ao-actions">
                        <Link className="cgn-ao-action detail" to={`/manage-orders/${order._id}`}><Eye size={15} /> Chi tiết</Link>

                        {order.status === "pending" && (
                          <button type="button" className="cgn-ao-action cancel" disabled={Boolean(busyId)} onClick={() => cancelOrder(order)}>
                            <Ban size={14} /> {busyId === order._id ? "Đang xử lý..." : "Hủy đơn"}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loading && !error && orders.length > 0 && (
          <div className="cgn-ao-footer">
            <p>Hiển thị {(page - 1) * PAGE_SIZE + 1} – {(page - 1) * PAGE_SIZE + orders.length} trong tổng số {pagination?.total ?? orders.length} đơn hàng</p>

            <Pagination pagination={pagination} onChange={setPage} />
          </div>
        )}
      </section>

      <div className="cgn-ao-note">
        <Info size={19} />
        <p>Admin chỉ được hủy đơn hàng đang chờ thanh toán. Hệ thống tự động cập nhật trạng thái thanh toán và quyền học thông qua quy trình thanh toán.</p>
      </div>
    </div>
  );
}