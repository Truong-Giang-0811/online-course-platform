import { useEffect, useRef, useState } from "react";
import { GraduationCap, Users, BookOpen, Search, RefreshCw, RotateCcw, Eye, X, ShieldCheck, ShieldOff, Wallet, CalendarDays, ReceiptText, CheckCircle2 } from "lucide-react";
import { getErrorMessage } from "../api/client";
import { enrollmentApi } from "../api/services";
import Alert from "../components/Alert";
import Pagination from "../components/Pagination";
import "./EnrollmentsPage.css";

const STATUS = {
  active: "Đang học",
  revoked: "Đã thu hồi quyền",
  refunded: "Đã hoàn tiền",
};

const EMPTY_STATS = { total: 0, active: 0, revoked: 0, refunded: 0 };
const PAGE_SIZE = 10;

const formatDate = (value, full = false) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return full ? date.toLocaleString("vi-VN") : date.toLocaleDateString("vi-VN");
};

function StudentAvatar({ student, large = false }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => { setFailed(false); }, [student?.avatarUrl]);

  return (
    <div className={`cgn-ae-avatar ${large ? "large" : ""}`}>
      {student?.avatarUrl && !failed ? (
        <img src={student.avatarUrl} alt="" onError={() => setFailed(true)} />
      ) : (
        <span>{(student?.fullName || "H").trim().charAt(0).toUpperCase() || "H"}</span>
      )}
    </div>
  );
}

function EnrollmentStatus({ status }) {
  return (
    <span className={`cgn-ae-status status-${status}`}>
      <i /> {STATUS[status] || status || "Không xác định"}
    </span>
  );
}

export default function EnrollmentsPage() {
  const [items, setItems] = useState([]);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [pagination, setPagination] = useState(null);

  const [keyword, setKeyword] = useState("");
  const [appliedKeyword, setAppliedKeyword] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [statsLoading, setStatsLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [error, setError] = useState("");
  const [statsError, setStatsError] = useState("");
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");

  const [selectedEnrollment, setSelectedEnrollment] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [detailReady, setDetailReady] = useState(false);

  const detailRequest = useRef(0);
  const actionLock = useRef(false);
  const closeButtonRef = useRef(null);

  const panelOpen = Boolean(selectedEnrollment);
  const hasFilters = Boolean(keyword || appliedKeyword || status !== "all" || page !== 1);

  const reload = () => setReloadKey((value) => value + 1);

  // LOAD ENROLLMENTS
  useEffect(() => {
    let cancelled = false;

    async function loadList() {
      setLoading(true);
      setError("");

      try {
        const params = {
          page,
          limit: PAGE_SIZE,
          ...(appliedKeyword.trim() ? { keyword: appliedKeyword.trim() } : {}),
          ...(status !== "all" ? { status } : {}),
        };

        const result = await enrollmentApi.list(params);

        if (cancelled) return;

        const totalPages = Math.max(1, result.pagination?.totalPages || 1);

        if (page > totalPages) {
          setPage(totalPages);
          return;
        }

        setItems(Array.isArray(result.data) ? result.data : []);
        setPagination(result.pagination || null);
      } catch (err) {
        if (cancelled) return;

        setItems([]);
        setPagination(null);
        setError(getErrorMessage(err, "Không thể tải danh sách đăng ký học."));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadList();

    return () => { cancelled = true; };
  }, [page, appliedKeyword, status, reloadKey]);

  // LOAD STATISTICS
  useEffect(() => {
    let cancelled = false;

    async function loadStats() {
      setStatsLoading(true);
      setStatsError("");

      try {
        const result = await enrollmentApi.stats();

        if (!cancelled) setStats({ ...EMPTY_STATS, ...(result.data || {}) });
      } catch (err) {
        if (!cancelled) setStatsError(getErrorMessage(err, "Không thể tải thống kê."));
      } finally {
        if (!cancelled) setStatsLoading(false);
      }
    }

    loadStats();

    return () => { cancelled = true; };
  }, [reloadKey]);

  // SEARCH & FILTER
  const submitSearch = (event) => {
    event.preventDefault();
    setPage(1);
    setAppliedKeyword(keyword.trim());
  };

  const changeStatus = (value) => {
    setStatus(value);
    setPage(1);
  };

  const resetFilters = () => {
    setKeyword("");
    setAppliedKeyword("");
    setStatus("all");
    setPage(1);
  };

  const clearSearch = () => {
    setKeyword("");
    setAppliedKeyword("");
    setPage(1);
  };

  // UPDATE ACCESS STATUS
  const updateStatus = async (item, nextStatus) => {
    if (actionLock.current) return;
    if (item.status === "refunded") return;
    if (!["active", "revoked"].includes(nextStatus)) return;
    if (item.status === nextStatus) return;

    const studentName = item.student?.fullName || "học viên này";
    const courseName = item.course?.title || "khóa học này";

    const message = nextStatus === "revoked"
      ? `Bạn có chắc chắn muốn thu hồi quyền học khóa "${courseName}" của "${studentName}" không?\n\nThao tác này không phải là hoàn tiền.`
      : `Bạn có chắc chắn muốn khôi phục quyền học khóa "${courseName}" cho "${studentName}" không?`;

    if (!window.confirm(message)) return;

    actionLock.current = true;
    setBusyId(item._id);
    setActionError("");
    setDetailError("");
    setNotice("");

    try {
      const result = await enrollmentApi.setStatus(item._id, nextStatus);

      const updated = result.data || { status: nextStatus };

      setItems((previous) => previous.map((row) =>
        row._id === item._id ? { ...row, ...updated } : row
      ));

      setSelectedEnrollment((previous) =>
        previous?._id === item._id ? { ...previous, ...updated } : previous
      );

      setNotice(result.message || (nextStatus === "revoked"
        ? "Đã thu hồi quyền học thành công."
        : "Đã khôi phục quyền học thành công."));

      reload();
    } catch (err) {
      const message = getErrorMessage(err, "Không thể cập nhật quyền học.");
      setActionError(message);

      if (selectedEnrollment?._id === item._id) setDetailError(message);
    } finally {
      actionLock.current = false;
      setBusyId("");
    }
  };

  // VIEW DETAIL
  const viewDetail = async (item) => {
    if (actionLock.current) return;

    const requestId = ++detailRequest.current;

    setSelectedEnrollment(item);
    setDetailLoading(true);
    setDetailReady(false);
    setDetailError("");

    try {
      const result = await enrollmentApi.get(item._id);

      if (requestId !== detailRequest.current) return;

      if (!result.data) throw new Error("Không tìm thấy lượt đăng ký học.");

      setSelectedEnrollment(result.data);
      setDetailReady(true);
    } catch (err) {
      if (requestId === detailRequest.current) {
        setDetailError(getErrorMessage(err, "Không thể tải chi tiết đăng ký."));
      }
    } finally {
      if (requestId === detailRequest.current) setDetailLoading(false);
    }
  };

  const closeDetail = () => {
    if (actionLock.current) return;

    detailRequest.current += 1;
    setSelectedEnrollment(null);
    setDetailLoading(false);
    setDetailReady(false);
    setDetailError("");
  };

  useEffect(() => {
    if (!panelOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !actionLock.current) {
        detailRequest.current += 1;
        setSelectedEnrollment(null);
        setDetailLoading(false);
        setDetailReady(false);
        setDetailError("");
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [panelOpen]);

  const statCards = [
    { label: "Tổng lượt đăng ký", value: stats.total, icon: Users, color: "purple", filter: "all", description: "Tất cả lượt đăng ký học" },
    { label: "Đang học", value: stats.active, icon: BookOpen, color: "green", filter: "active", description: "Đang được cấp quyền học" },
    { label: "Đã thu hồi quyền", value: stats.revoked, icon: ShieldOff, color: "red", filter: "revoked", description: "Đã bị thu hồi quyền học" },
    { label: "Đã hoàn tiền", value: stats.refunded, icon: Wallet, color: "orange", filter: "refunded", description: "Đăng ký đã được hoàn tiền" },
  ];

  return (
    <div className="cgn-admin-enrollments">

      {/* HEADER */}
      <header className="cgn-ae-header">
        <div>
          <span className="cgn-ae-eyebrow"><GraduationCap size={15} /> QUẢN TRỊ HỆ THỐNG</span>
          <h1>Quản lý đăng ký học</h1>
          <p>Theo dõi lượt đăng ký khóa học, thông tin học viên và trạng thái quyền học.</p>
        </div>
        <div className="cgn-ae-header-icon"><GraduationCap size={37} strokeWidth={1.6} /></div>
      </header>

      {/* STATISTICS */}
      <section className="cgn-ae-stats">
        {statCards.map(({ label, value, icon: Icon, color, filter, description }) => (
          <button key={filter} type="button" className={`cgn-ae-stat ${color} ${status === filter ? "selected" : ""}`} aria-pressed={status === filter} onClick={() => changeStatus(filter)}>
            <div className="cgn-ae-stat-top">
              <span>{label}</span>
              <div className="cgn-ae-stat-icon"><Icon size={21} /></div>
            </div>
            <strong>{statsLoading ? "..." : statsError ? "—" : Number(value || 0).toLocaleString("vi-VN")}</strong>
            <small>{description}</small>
          </button>
        ))}
      </section>

      <Alert>{statsError}</Alert>
      <Alert>{error}</Alert>
      <Alert>{actionError}</Alert>
      <Alert type="success">{notice}</Alert>

      {/* LIST */}
      <section className="cgn-ae-list-panel">
        <div className="cgn-ae-list-heading">
          <div className="cgn-ae-list-title">
            <span className="cgn-ae-section-icon"><BookOpen size={21} /></span>
            <div>
              <h2>Danh sách đăng ký học</h2>
              <p>Tìm kiếm theo học viên, email hoặc tên khóa học.</p>
            </div>
          </div>

          <div className="cgn-ae-list-tools">
            <span className="cgn-ae-total">{loading || error ? "—" : pagination?.total ?? items.length} lượt đăng ký</span>
            <button type="button" className="cgn-ae-icon-button" title="Làm mới" aria-label="Làm mới" disabled={loading || Boolean(busyId)} onClick={reload}>
              <RefreshCw size={17} className={loading ? "cgn-ae-spin" : ""} />
            </button>
          </div>
        </div>

        {/* FILTERS */}
        <form className="cgn-ae-filters" onSubmit={submitSearch}>
          <div className="cgn-ae-search">
            <Search size={17} />
            <input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="Tìm học viên, email, khóa học..." aria-label="Tìm kiếm đăng ký học" />

            {keyword && (
              <button type="button" onClick={clearSearch} aria-label="Xóa từ khóa"><X size={15} /></button>
            )}
          </div>

          <select value={status} onChange={(event) => changeStatus(event.target.value)} aria-label="Lọc trạng thái">
            <option value="all">Tất cả trạng thái</option>
            <option value="active">Đang học</option>
            <option value="revoked">Đã thu hồi quyền</option>
            <option value="refunded">Đã hoàn tiền</option>
          </select>

          <button type="submit" className="cgn-ae-primary"><Search size={15} /> Tìm kiếm</button>

          {hasFilters && (
            <button type="button" className="cgn-ae-secondary" onClick={resetFilters}><RotateCcw size={15} /> Đặt lại</button>
          )}
        </form>

        {/* TABLE */}
        {loading ? (
          <div className="cgn-ae-empty">
            <RefreshCw size={30} className="cgn-ae-spin" />
            <h3>Đang tải danh sách đăng ký...</h3>
            <p>Hệ thống đang lấy thông tin đăng ký học.</p>
          </div>
        ) : error ? (
          <div className="cgn-ae-empty">
            <RefreshCw size={30} />
            <h3>Không thể tải dữ liệu</h3>
            <p>Vui lòng thử tải lại danh sách.</p>
            <button type="button" className="cgn-ae-secondary" onClick={reload}><RefreshCw size={15} /> Thử lại</button>
          </div>
        ) : items.length === 0 ? (
          <div className="cgn-ae-empty">
            <span className="cgn-ae-empty-icon"><BookOpen size={31} /></span>
            <h3>{hasFilters ? "Không tìm thấy lượt đăng ký phù hợp" : "Chưa có lượt đăng ký học"}</h3>
            <p>{hasFilters ? "Hãy thử thay đổi từ khóa hoặc bộ lọc." : "Các lượt đăng ký sẽ xuất hiện khi học viên đăng ký khóa học."}</p>

            {hasFilters && (
              <button type="button" className="cgn-ae-secondary" onClick={resetFilters}><RotateCcw size={15} /> Đặt lại bộ lọc</button>
            )}
          </div>
        ) : (
          <div className="cgn-ae-table-wrap">
            <table className="cgn-ae-table">
              <thead>
                <tr>
                  <th>STT</th>
                  <th>Học viên</th>
                  <th>Khóa học</th>
                  <th>Ngày đăng ký</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>

              <tbody>
                {items.map((item, index) => (
                  <tr key={item._id}>
                    <td className="cgn-ae-muted">{(page - 1) * PAGE_SIZE + index + 1}</td>

                    <td>
                      <div className="cgn-ae-student">
                        <StudentAvatar student={item.student} />
                        <div>
                          <strong>{item.student?.fullName || "Không xác định"}</strong>
                          <small>{item.student?.email || "—"}</small>
                        </div>
                      </div>
                    </td>

                    <td>
                      <div className="cgn-ae-course">
                        <span className="cgn-ae-course-icon"><BookOpen size={17} /></span>
                        <strong>{item.course?.title || "Khóa học không tồn tại"}</strong>
                      </div>
                    </td>

                    <td className="cgn-ae-date">{formatDate(item.enrolledAt)}</td>
                    <td><EnrollmentStatus status={item.status} /></td>

                    <td>
                      <div className="cgn-ae-actions">
                        <button type="button" className="cgn-ae-action detail" disabled={Boolean(busyId)} onClick={() => viewDetail(item)}>
                          <Eye size={15} /> Chi tiết
                        </button>

                        {item.status === "active" && (
                          <button type="button" className="cgn-ae-action revoke" disabled={Boolean(busyId)} onClick={() => updateStatus(item, "revoked")}>
                            <ShieldOff size={15} /> {busyId === item._id ? "Đang xử lý..." : "Thu hồi quyền"}
                          </button>
                        )}

                        {item.status === "revoked" && (
                          <button type="button" className="cgn-ae-action restore" disabled={Boolean(busyId)} onClick={() => updateStatus(item, "active")}>
                            <ShieldCheck size={15} /> {busyId === item._id ? "Đang xử lý..." : "Khôi phục quyền"}
                          </button>
                        )}

                        {item.status === "refunded" && <small className="cgn-ae-muted">Không thể kích hoạt lại</small>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loading && !error && items.length > 0 && (
          <div className="cgn-ae-footer">
            <p>Hiển thị {(page - 1) * PAGE_SIZE + 1} – {(page - 1) * PAGE_SIZE + items.length} trong tổng số {pagination?.total ?? items.length} lượt đăng ký</p>
            <Pagination pagination={pagination} onChange={setPage} />
          </div>
        )}
      </section>

      {/* DETAIL PANEL */}
      {selectedEnrollment && (
        <div className="cgn-ae-overlay" onMouseDown={(event) => {
          if (event.target === event.currentTarget) closeDetail();
        }}>
          <aside className="cgn-ae-panel" role="dialog" aria-modal="true" aria-labelledby="cgn-ae-panel-title">

            <header className="cgn-ae-panel-header">
              <div>
                <span className="cgn-ae-eyebrow"><BookOpen size={14} /> QUẢN LÝ ĐĂNG KÝ HỌC</span>
                <h2 id="cgn-ae-panel-title">Chi tiết đăng ký học</h2>
              </div>

              <button ref={closeButtonRef} type="button" className="cgn-ae-icon-button" disabled={Boolean(busyId)} aria-label="Đóng" onClick={closeDetail}>
                <X size={21} />
              </button>
            </header>

            <div className="cgn-ae-panel-body">
              <Alert>{detailError}</Alert>

              {detailLoading ? (
                <div className="cgn-ae-empty">
                  <RefreshCw size={28} className="cgn-ae-spin" />
                  <p>Đang tải thông tin đăng ký...</p>
                </div>
              ) : !detailReady ? (
                <div className="cgn-ae-empty">
                  <h3>Không thể tải chi tiết</h3>
                  <button type="button" className="cgn-ae-secondary" onClick={() => viewDetail(selectedEnrollment)}><RefreshCw size={15} /> Thử lại</button>
                </div>
              ) : (
                <>
                  <section className="cgn-ae-profile">
                    <StudentAvatar student={selectedEnrollment.student} large />
                    <div>
                      <h3>{selectedEnrollment.student?.fullName || "Không xác định"}</h3>
                      <p>{selectedEnrollment.student?.email || "—"}</p>
                      <EnrollmentStatus status={selectedEnrollment.status} />
                    </div>
                  </section>

                  {/* COURSE INFORMATION */}
                  <section className="cgn-ae-detail-section">
                    <div className="cgn-ae-detail-heading">
                      <span className="cgn-ae-section-icon"><BookOpen size={20} /></span>
                      <div>
                        <h3>Thông tin khóa học</h3>
                        <p>Khóa học mà học viên đã đăng ký.</p>
                      </div>
                    </div>

                    <div className="cgn-ae-course-preview">
                      {selectedEnrollment.course?.coverImageUrl && (
                        <img src={selectedEnrollment.course.coverImageUrl} alt="Ảnh bìa khóa học" onError={(event) => { event.currentTarget.style.display = "none"; }} />
                      )}

                      <div>
                        <strong>{selectedEnrollment.course?.title || "Khóa học không tồn tại"}</strong>
                        <span>
                          {selectedEnrollment.course?.price == null
                            ? "Chưa có thông tin giá"
                            : Number(selectedEnrollment.course.price) === 0
                              ? "Khóa học miễn phí"
                              : `${Number(selectedEnrollment.course.price).toLocaleString("vi-VN")} ₫`}
                        </span>
                      </div>
                    </div>
                  </section>

                  {/* ENROLLMENT INFORMATION */}
                  <section className="cgn-ae-detail-section">
                    <div className="cgn-ae-detail-heading">
                      <span className="cgn-ae-section-icon"><ReceiptText size={20} /></span>
                      <div>
                        <h3>Thông tin đăng ký</h3>
                        <p>Thông tin liên kết và thời gian đăng ký học.</p>
                      </div>
                    </div>

                    <dl className="cgn-ae-detail-list">
                      <div>
                        <dt><CalendarDays size={15} /> Ngày đăng ký</dt>
                        <dd>{formatDate(selectedEnrollment.enrolledAt, true)}</dd>
                      </div>

                      <div>
                        <dt>Hình thức đăng ký</dt>
                        <dd>{selectedEnrollment.order ? "Qua đơn hàng" : "Đăng ký trực tiếp, không có đơn hàng"}</dd>
                      </div>

                      <div>
                        <dt>Mã đơn hàng liên kết</dt>
                        <dd className="cgn-ae-code">{selectedEnrollment.order || "Không có"}</dd>
                      </div>

                      <div>
                        <dt>Mã lượt đăng ký</dt>
                        <dd className="cgn-ae-code">{selectedEnrollment._id}</dd>
                      </div>

                      <div>
                        <dt>Cập nhật gần nhất</dt>
                        <dd>{formatDate(selectedEnrollment.updatedAt, true)}</dd>
                      </div>
                    </dl>
                  </section>

                  {/* ACCESS MANAGEMENT */}
                  <section className="cgn-ae-access-panel">
                    <div className="cgn-ae-detail-heading">
                      <span className="cgn-ae-section-icon"><ShieldCheck size={20} /></span>
                      <div>
                        <h3>Quản lý quyền học</h3>
                        <p>Kiểm soát quyền truy cập khóa học.</p>
                      </div>
                    </div>

                    <div className="cgn-ae-access-status">
                      <strong>Trạng thái hiện tại</strong>
                      <EnrollmentStatus status={selectedEnrollment.status} />
                    </div>

                    {selectedEnrollment.status === "active" ? (
                      <>
                        <p>Lượt đăng ký đang có hiệu lực. Bạn có thể thu hồi quyền học nếu cần thiết. Thao tác này không thực hiện hoàn tiền.</p>

                        <button type="button" className="cgn-ae-action revoke" disabled={Boolean(busyId)} onClick={() => updateStatus(selectedEnrollment, "revoked")}>
                          <ShieldOff size={16} /> {busyId ? "Đang xử lý..." : "Thu hồi quyền học"}
                        </button>
                      </>
                    ) : selectedEnrollment.status === "revoked" ? (
                      <>
                        <p>Quyền học đã bị thu hồi. Bạn có thể khôi phục lượt đăng ký để cấp lại quyền học.</p>

                        <button type="button" className="cgn-ae-action restore" disabled={Boolean(busyId)} onClick={() => updateStatus(selectedEnrollment, "active")}>
                          <CheckCircle2 size={16} /> {busyId ? "Đang xử lý..." : "Khôi phục quyền học"}
                        </button>
                      </>
                    ) : selectedEnrollment.status === "refunded" ? (
                      <p>Lượt đăng ký đã được hoàn tiền và không thể kích hoạt lại tại trang này.</p>
                    ) : (
                      <p>Trạng thái lượt đăng ký không xác định.</p>
                    )}
                  </section>
                </>
              )}
            </div>

            <footer className="cgn-ae-panel-footer">
              <button type="button" className="cgn-ae-secondary" disabled={Boolean(busyId)} onClick={closeDetail}>Đóng chi tiết</button>
            </footer>
          </aside>
        </div>
      )}
    </div>
  );
}