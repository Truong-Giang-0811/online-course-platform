import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { getErrorMessage } from "../api/client";
import { cartApi, courseApi, discoveryApi, enrollmentApi, wishlistApi } from "../api/services";
import Alert from "../components/Alert";
import Curriculum from "../components/Curriculum";
import { useAuth } from "../context/auth-context";
import { formatPrice, getCourseStatusLabel } from "../utils/constants";
import "./CourseDetailPage.css";

const getInitial = (value = "") => value.trim().charAt(0).toUpperCase() || "G";

export default function CourseDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [course, setCourse] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [enrollmentInfo, setEnrollmentInfo] = useState(null);

  useEffect(() => {
    let ignore = false;
    setLoading(true);
    setError("");
    (user ? courseApi.get(id) : discoveryApi.get(id))
      .then((res) => !ignore && setCourse(res.data))
      .catch((err) => !ignore && setError(getErrorMessage(err, "Không thể tải thông tin khóa học.")))
      .finally(() => !ignore && setLoading(false));
    return () => { ignore = true; };
  }, [id, reloadKey, user]);

  useEffect(() => {
    let ignore = false;
    if (user?.role !== "student") { setEnrollmentInfo(null); return () => { ignore = true; }; }
    enrollmentApi.check(id)
      .then((res) => !ignore && setEnrollmentInfo(res.data || null))
      .catch(() => !ignore && setEnrollmentInfo(null));
    return () => { ignore = true; };
  }, [id, user?.role]);

  const isAdmin = user?.role === "admin";
  const isOwner = user?.role === "instructor" &&
    (course?.instructor?._id === user?.id || course?.instructor?._id === user?._id);
  const canManage = Boolean(isAdmin || isOwner);
  const editable = canManage && ["draft", "rejected"].includes(course?.status);
  const reviewing = canManage && course?.status === "pending";
  const tagNames = useMemo(() => (course?.tags || []).map((tag) => tag?.name).filter(Boolean), [course]);

  useEffect(() => {
    if (!reviewing) return;
    let stopped = false;
    let timer;
    const refresh = async () => {
      try {
        const { data } = await courseApi.get(id);
        if (stopped) return;
        setCourse(data);
        if (data.status !== "pending") return;
      } catch (err) {
        if (stopped) return;
        setError(getErrorMessage(err, "Không thể tải trạng thái kiểm duyệt."));
      }
      timer = setTimeout(refresh, 5000);
    };
    timer = setTimeout(refresh, 5000);
    return () => { stopped = true; clearTimeout(timer); };
  }, [id, reviewing, reloadKey]);

  const run = async (action) => {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const result = await action();
      setNotice(result?.message || "Cập nhật trạng thái khóa học thành công.");
      setReloadKey((key) => key + 1);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEnrollmentAction = async () => {
    if (!user) { navigate("/login", { state: { from: `/courses/${id}` } }); return; }
    if (course.price > 0) {
      setError("Khóa học có phí cần được thêm vào giỏ hàng trước khi tạo đơn và thanh toán ở Phase 10–11.");
      return;
    }
    if (enrollmentInfo?.canAccess) { navigate(`/learn/${course._id}`); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await enrollmentApi.enrollFree(course._id);
      setEnrollmentInfo({ enrolled: true, canAccess: true, status: "active", enrollmentId: result.data?._id });
      setNotice(result.message || "Đăng ký khóa học thành công.");
    } catch (err) { setError(getErrorMessage(err)); }
    finally { setBusy(false); }
  };

  const handleShoppingAction = async (action, successMessage) => {
    if (!user) { navigate("/login", { state: { from: `/courses/${id}` } }); return; }
    if (user.role !== "student") return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await action();
      setNotice(result?.message || successMessage);
    } catch (err) { setError(getErrorMessage(err)); }
    finally { setBusy(false); }
  };

  const handleDelete = async () => {
    if (!window.confirm(`Xóa khóa học "${course.title}"? Toàn bộ chương và bài học sẽ bị xóa.`)) return;
    setBusy(true);
    try {
      await courseApi.remove(course._id);
      navigate(user?.role === "instructor" ? "/my-courses" : "/courses");
    } catch (err) {
      setError(getErrorMessage(err));
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="course-detail-loading" aria-label="Đang tải khóa học">
        <div className="course-detail-skeleton course-detail-skeleton-hero" />
        <div className="course-detail-skeleton course-detail-skeleton-panel" />
      </div>
    );
  }

  if (!course) {
    return (
      <div className="course-detail-error">
        <Alert>{error || "Không tìm thấy khóa học."}</Alert>
        <Link className="btn" to="/courses">← Quay lại danh sách khóa học</Link>
      </div>
    );
  }

  const instructorName = course.instructor?.fullName || "Giảng viên OrbitLearn";
  const categoryName = course.category?.name || "Chưa phân loại";
  const statusLabel = getCourseStatusLabel(course);

  return (
    <div className="course-detail-page">
      <div className="course-detail-breadcrumb">
        <Link to="/courses">Khóa học</Link><span>/</span><span>{categoryName}</span><span>/</span><strong>Chi tiết</strong>
      </div>

      <section className="course-detail-hero">
        <div className="course-detail-hero-copy">
          <div className="course-detail-topline">
            <span className="course-detail-category">{categoryName}</span>
            {canManage && <span className={`course-detail-status status-${course.status}`}>{statusLabel}</span>}
          </div>
          <h1>{course.title}</h1>
          <p className="course-detail-summary">{course.description || "Khóa học chưa có phần mô tả."}</p>
          <div className="course-detail-instructor">
            <span className="course-instructor-avatar">{getInitial(instructorName)}</span>
            <span><small>Được xây dựng bởi</small><strong>{instructorName}</strong></span>
          </div>
          {tagNames.length > 0 && (
            <div className="course-detail-tags">
              {tagNames.map((tag) => <span key={tag}>#{tag}</span>)}
            </div>
          )}
          {canManage && (
            <div className="course-detail-management-actions">
              {editable && <Link className="btn btn-primary" to={`/courses/${course._id}/edit`}>Chỉnh sửa khóa học</Link>}
              {course.status === "published" || reviewing
                ? <button className="btn" disabled={busy} onClick={() => run(() => courseApi.unpublish(course._id))}>{reviewing ? "Rút về bản nháp" : "Gỡ xuất bản"}</button>
                : <button className="btn btn-primary" disabled={busy} onClick={() => run(() => courseApi.publish(course._id))}>Xuất bản khóa học</button>}
              {(isAdmin || course.status === "draft") && <button className="btn btn-danger" disabled={busy} onClick={handleDelete}>Xóa</button>}
            </div>
          )}
          {!canManage && user?.role !== "instructor" && (
            <div className="course-detail-enrollment-actions">
              {enrollmentInfo?.canAccess ? (
                <button className="btn btn-primary" onClick={() => navigate(`/learn/${course._id}`)}>Vào học ngay</button>
              ) : ["pending", "rejected"].includes(course.status) ? (
                <p className="course-detail-access-message">Nội dung khóa học đang được xem xét trước khi mở cho học viên.</p>
              ) : enrollmentInfo?.status === "revoked" || enrollmentInfo?.status === "refunded" ? (
                <p className="course-detail-access-message">Quyền học của bạn hiện không còn hiệu lực. Vui lòng liên hệ quản trị viên.</p>
              ) : course.price === 0 ? (
                <button className="btn btn-primary" disabled={busy} onClick={handleEnrollmentAction}>{busy ? "Đang đăng ký..." : user ? "Đăng ký học miễn phí" : "Đăng nhập để đăng ký miễn phí"}</button>
              ) : (
                <button className="btn btn-primary" disabled={busy} onClick={() => handleShoppingAction(() => cartApi.add(course._id), "Đã thêm khóa học vào giỏ hàng.")}>Thêm vào giỏ hàng</button>
              )}
              {course.status === "published" && <button className="btn" disabled={busy} onClick={() => handleShoppingAction(() => wishlistApi.add(course._id), "Đã thêm khóa học vào danh sách yêu thích.")}>♡ Yêu thích</button>}
            </div>
          )}
        </div>
        <div className="course-detail-cover-wrap">
          {course.coverImageUrl
            ? <img className="course-detail-cover" src={course.coverImageUrl} alt={`Ảnh bìa ${course.title}`} />
            : <div className="course-detail-cover-placeholder"><span>O</span><small>ORBITLEARN COURSE</small></div>}
          <div className="course-detail-price-card">
            <small>HỌC PHÍ</small>
            <strong>{formatPrice(course.price)}</strong>
            <span>Giá niêm yết của khóa học</span>
          </div>
        </div>
      </section>

      <Alert type="success">{notice}</Alert>
      <Alert>{error}</Alert>
      {canManage && course.status === "rejected" && <Alert>{course.rejectionReason}</Alert>}

      <div className="course-detail-content-grid">
        <main className="course-detail-main">
          <section className="course-detail-panel">
            <div className="course-detail-section-heading">
              <span className="course-detail-kicker">OVERVIEW</span>
              <h2>Giới thiệu khóa học</h2>
            </div>
            <div className="course-detail-description">
              {course.description
                ? course.description.split(/\r?\n/).map((line, index) => line ? <p key={index}>{line}</p> : <div key={index} className="course-detail-paragraph-gap" />)
                : <p className="course-detail-muted">Giảng viên chưa bổ sung mô tả cho khóa học này.</p>}
            </div>
          </section>

          {canManage ? (
            <section className="course-detail-curriculum">
              <div className="course-detail-section-heading">
                <span className="course-detail-kicker">COURSE BUILDER</span>
                <h2>Nội dung khóa học</h2>
                <p>Quản lý chương, bài học và tài liệu trong khóa học.</p>
              </div>
              <Curriculum courseId={course._id} editable={editable} reviewing={reviewing} canReview={reviewing && isAdmin} />
            </section>
          ) : (
            <section className="course-detail-panel course-detail-curriculum-notice">
              <div className="course-detail-notice-icon">▤</div>
              <div>
                <h2>Nội dung chương trình học</h2>
                <p>{enrollmentInfo?.canAccess ? "Mở khu vực học tập để xem chương, bài học và tài liệu." : ["pending", "rejected"].includes(course.status) ? "Bài học sẽ hiển thị sau khi khóa học được duyệt." : "Đăng ký để xem chương, bài học và tài liệu."}</p>
                {enrollmentInfo?.canAccess && <button className="btn btn-primary" onClick={() => navigate(`/learn/${course._id}`)}>Mở nội dung học tập</button>}
              </div>
            </section>
          )}
        </main>

        <aside className="course-detail-aside">
          <section className="course-detail-panel course-detail-facts">
            <span className="course-detail-kicker">COURSE INFORMATION</span>
            <h2>Thông tin khóa học</h2>
            <div className="course-detail-fact"><span className="fact-icon">◈</span><span><small>Danh mục</small><strong>{categoryName}</strong></span></div>
            <div className="course-detail-fact"><span className="fact-icon">◎</span><span><small>Giảng viên</small><strong>{instructorName}</strong></span></div>
            <div className="course-detail-fact"><span className="fact-icon">₫</span><span><small>Học phí</small><strong>{formatPrice(course.price)}</strong></span></div>
            {canManage && <div className="course-detail-fact"><span className="fact-icon">◷</span><span><small>Trạng thái</small><strong>{statusLabel}</strong></span></div>}
            {tagNames.length > 0 && <div className="course-detail-aside-tags"><small>THẺ KHÓA HỌC</small><div>{tagNames.map((tag) => <span key={tag}>#{tag}</span>)}</div></div>}
          </section>
          <div className="course-detail-back-link"><Link to="/courses">← Khám phá khóa học khác</Link></div>
        </aside>
      </div>
    </div>
  );
}
