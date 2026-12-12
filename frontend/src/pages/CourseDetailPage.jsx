
import {
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  Link,
  useNavigate,
  useParams,
} from "react-router-dom";

import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock3,
  Eye,
  EyeOff,
  FolderOpen,
  GraduationCap,
  Heart,
  Layers3,
  Pencil,
  PlayCircle,
  ShoppingCart,
  Tag,
  Trash2,
  UserRound,
} from "lucide-react";

import { getErrorMessage } from "../api/client";
import {
  cartApi,
  courseApi,
  discoveryApi,
  enrollmentApi,
  wishlistApi,
} from "../api/services";

import { useAuth } from "../context/auth-context";
import {
  formatPrice,
  getCoursePublicationAction,
  getCourseStatusLabel,
  isEditableCourseStatus,
} from "../utils/constants";

import Alert from "../components/Alert";
import Curriculum from "../components/Curriculum";
import "./CourseDetailPage.css";

// ===================================================
// HELPERS
// ===================================================

const getId = (value) => {
  if (!value) return "";
  if (typeof value === "string") return value;
  return String(value._id || value.id || "");
};

const getInitial = (name = "") =>
  name.trim().charAt(0).toUpperCase() || "G";

// ===================================================
// MAIN PAGE
// ===================================================

export default function CourseDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const role = user?.role || "guest";
  const userId = getId(user);

  const isAdmin = role === "admin";
  const isInstructor =
    role === "instructor";
  const isStudent = role === "student";

  const [course, setCourse] =
    useState(null);

  const [
    enrollmentInfo,
    setEnrollmentInfo,
  ] = useState(null);

  const [loading, setLoading] =
    useState(true);
  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");
  const [notice, setNotice] =
    useState("");

  const [reloadKey, setReloadKey] =
    useState(0);

  // ===================================================
  // LOAD COURSE
  // ===================================================

  useEffect(() => {
    let cancelled = false;

    const loadCourse = async () => {
      try {
        const response = user
          ? await courseApi.get(id)
          : await discoveryApi.get(id);

        if (cancelled) return;

        setCourse(response?.data || null);
        setError("");
      } catch (err) {
        if (cancelled) return;

        setCourse(null);
        setError(
          getErrorMessage(
            err,
            "Không thể tải thông tin khóa học."
          )
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadCourse();

    return () => {
      cancelled = true;
    };
  }, [id, reloadKey, user]);

  // ===================================================
  // CHECK STUDENT ENROLLMENT
  // ===================================================

  useEffect(() => {
    if (!isStudent) return;

    let cancelled = false;

    const checkEnrollment = async () => {
      try {
        const response =
          await enrollmentApi.check(id);

        if (!cancelled) {
          setEnrollmentInfo(
            response?.data || null
          );
        }
      } catch {
        if (!cancelled) {
          setEnrollmentInfo(null);
        }
      }
    };

    checkEnrollment();

    return () => {
      cancelled = true;
    };
  }, [id, isStudent]);

  // ===================================================
  // PERMISSIONS
  // ===================================================

  const isOwner =
    isInstructor &&
    Boolean(course) &&
    Boolean(userId) &&
    getId(course.instructor) === userId;

  // Admin: quản lý trạng thái và kiểm tra.
  // Instructor: quản lý khóa học của mình.
  const canManage = isAdmin || isOwner;

  const canEdit = isOwner && isEditableCourseStatus(course?.status);
  const reviewing = canManage && course?.status === "pending";
  const publicationAction = getCoursePublicationAction(course?.status);

  const isPublished =
    course?.status === "published";

  const canDelete =
    isAdmin ||
    (isOwner &&
      course?.status === "draft");

  const canAccess =
    enrollmentInfo?.canAccess === true;

  useEffect(() => {
    if (!reviewing) return;

    let cancelled = false;
    let timer;
    const refresh = async () => {
      try {
        const { data } = await courseApi.get(id);
        if (cancelled) return;
        setCourse(data);
        if (data.status !== "pending") return;
      } catch (error) {
        if (cancelled) return;
        setError(getErrorMessage(error, "Không thể tải trạng thái kiểm duyệt."));
      }
      timer = setTimeout(refresh, 5000);
    };

    timer = setTimeout(refresh, 5000);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [id, reviewing, reloadKey]);

  const tagNames = useMemo(() => {
    if (!Array.isArray(course?.tags)) {
      return [];
    }

    return course.tags
      .map((item) =>
        typeof item === "string"
          ? item
          : item?.name
      )
      .filter(Boolean);
  }, [course]);

  // ===================================================
  // ROUTES
  // ===================================================

  const backPath = isAdmin
    ? "/manage-courses"
    : isInstructor
      ? "/my-courses"
      : "/courses";

  const backLabel = isAdmin
    ? "Quản lý khóa học"
    : isInstructor
      ? "Khóa học của tôi"
      : "Khám phá khóa học";

  // ===================================================
  // PUBLISH / UNPUBLISH
  // ===================================================

  const handleTogglePublish = async () => {
    if (!course || busy || !canManage) {
      return;
    }

    const action = publicationAction.label.toLowerCase();

    const confirmed = window.confirm(
      `Bạn có chắc muốn ${action} khóa học "${course.title}"?`
    );

    if (!confirmed) return;

    setBusy(true);
    setError("");
    setNotice("");

    try {
      const response = publicationAction.withdraw
        ? await courseApi.unpublish(id)
        : await courseApi.publish(id);

      setNotice(
        response?.message || `Đã ${action}.`
      );

      setReloadKey(
        (previous) => previous + 1
      );
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          "Không thể cập nhật trạng thái khóa học."
        )
      );
    } finally {
      setBusy(false);
    }
  };

  // ===================================================
  // DELETE COURSE
  // ===================================================

  const handleDelete = async () => {
    if (!course || !canDelete || busy) {
      return;
    }

    const confirmed = window.confirm(
      `Bạn có chắc muốn xóa khóa học "${course.title}"?`
    );

    if (!confirmed) return;

    setBusy(true);
    setError("");

    try {
      await courseApi.remove(id);
      navigate(backPath, {
        replace: true,
      });
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          "Không thể xóa khóa học."
        )
      );
      setBusy(false);
    }
  };

  // ===================================================
  // STUDENT: FREE ENROLLMENT
  // ===================================================

  const handleEnroll = async () => {
    if (!course || busy) return;

    if (!user) {
      navigate("/login", {
        state: {
          from: `/courses/${id}`,
        },
      });
      return;
    }

    if (!isStudent) return;

    if (canAccess) {
      navigate(`/learn/${id}`);
      return;
    }

    if (Number(course.price) > 0) {
      setError(
        "Khóa học có phí cần được thanh toán trước khi bắt đầu học."
      );
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");

    try {
      const response =
        await enrollmentApi.enrollFree(id);

      setEnrollmentInfo({
        enrolled: true,
        canAccess: true,
        status: "active",
        enrollmentId:
          response?.data?._id || null,
      });

      setNotice(
        response?.message ||
          "Đăng ký khóa học thành công."
      );
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          "Không thể đăng ký khóa học."
        )
      );
    } finally {
      setBusy(false);
    }
  };

  // ===================================================
  // STUDENT: CART / WISHLIST
  // ===================================================

  const handleShoppingAction = async (
    action,
    successMessage
  ) => {
    if (!user) {
      navigate("/login", {
        state: {
          from: `/courses/${id}`,
        },
      });
      return;
    }

    if (!isStudent || busy) return;

    setBusy(true);
    setError("");
    setNotice("");

    try {
      const response = await action();
      setNotice(
        response?.message ||
          successMessage
      );
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          "Không thể thực hiện thao tác."
        )
      );
    } finally {
      setBusy(false);
    }
  };

  // ===================================================
  // LOADING / ERROR
  // ===================================================

  if (loading) {
    return (
      <div className="cgn-detail-loading">
        <div className="cgn-detail-skeleton hero" />
        <div className="cgn-detail-skeleton body" />
      </div>
    );
  }

  if (!course) {
    return (
      <div className="cgn-detail-error">
        <Alert>
          {error ||
            "Không tìm thấy khóa học."}
        </Alert>

        <Link
          to={backPath}
          className="cgn-detail-btn secondary"
        >
          <ArrowLeft size={17} />
          Quay lại danh sách
        </Link>
      </div>
    );
  }

  // ===================================================
  // DISPLAY DATA
  // ===================================================

  const instructorName =
    course.instructor?.fullName ||
    "Giảng viên CGNdemy";

  const instructorAvatar =
    course.instructor?.avatarUrl || "";

  const categoryName =
    course.category?.name ||
    "Chưa phân loại";

  const statusLabel = getCourseStatusLabel(course);

  const coursePrice = formatPrice(
    course.price ?? 0
  );

  const isFree =
    Number(course.price) === 0;

  // ===================================================
  // ACTIONS
  // ===================================================

  const renderMainActions = () => {
    if (canManage) {
      return (
        <div className="cgn-detail-actions">
          {canEdit && (
            <Link
              to={`/courses/${id}/edit`}
              className="cgn-detail-btn primary"
            >
              <Pencil size={17} />
              Chỉnh sửa khóa học
            </Link>
          )}

          <button
            type="button"
            className="cgn-detail-btn secondary"
            disabled={busy}
            onClick={handleTogglePublish}
          >
            {publicationAction.withdraw ? (
              <EyeOff size={17} />
            ) : (
              <Eye size={17} />
            )}

            {busy
              ? "Đang xử lý..."
              : publicationAction.label}
          </button>

          {canDelete && (
            <button
              type="button"
              className="cgn-detail-btn danger"
              disabled={busy}
              onClick={handleDelete}
            >
              <Trash2 size={17} />
              Xóa khóa học
            </button>
          )}
        </div>
      );
    }

    if (isInstructor) return null;

    if (
      enrollmentInfo?.status === "revoked" ||
      enrollmentInfo?.status === "refunded"
    ) {
      return (
        <p className="cgn-detail-access-warning">
          Quyền truy cập khóa học không còn
          hiệu lực. Vui lòng liên hệ quản trị
          viên để được hỗ trợ.
        </p>
      );
    }

    if (canAccess) {
      return (
        <div className="cgn-detail-actions">
          <Link
            to={`/learn/${id}`}
            className="cgn-detail-btn primary"
          >
            <PlayCircle size={19} />
            Vào học ngay
          </Link>
        </div>
      );
    }

    if (!isPublished) {
      return (
        <p className="cgn-detail-access-warning">
          Khóa học chưa mở đăng ký.
        </p>
      );
    }

    return (
      <div className="cgn-detail-actions">
        {isFree ? (
          <button
            type="button"
            className="cgn-detail-btn primary"
            disabled={busy}
            onClick={handleEnroll}
          >
            <GraduationCap size={18} />
            {busy
              ? "Đang đăng ký..."
              : user
                ? "Đăng ký học miễn phí"
                : "Đăng nhập để đăng ký"}
          </button>
        ) : (
          <button
            type="button"
            className="cgn-detail-btn primary"
            disabled={busy}
            onClick={() =>
              handleShoppingAction(
                () => cartApi.add(id),
                "Đã thêm khóa học vào giỏ hàng."
              )
            }
          >
            <ShoppingCart size={18} />
            Thêm vào giỏ hàng
          </button>
        )}

        <button
          type="button"
          className="cgn-detail-btn secondary"
          disabled={busy}
          onClick={() =>
            handleShoppingAction(
              () => wishlistApi.add(id),
              "Đã thêm khóa học vào yêu thích."
            )
          }
        >
          <Heart size={17} />
          Yêu thích
        </button>
      </div>
    );
  };

  // ===================================================
  // RENDER
  // ===================================================

  return (
    <div
      className={`cgn-detail cgn-detail-${role}`}
    >
      <nav className="cgn-detail-breadcrumb">
        <Link to={backPath}>
          <ArrowLeft size={16} />
          {backLabel}
        </Link>

        <span>/</span>
        <span>{categoryName}</span>
        <span>/</span>
        <strong>Chi tiết khóa học</strong>
      </nav>

      <Alert type="success">{notice}</Alert>
      <Alert>{error}</Alert>
      {canManage && course.status === "rejected" && <Alert>{course.rejectionReason}</Alert>}

      {/* HERO */}

      <section className="cgn-detail-hero">
        <div className="cgn-detail-hero-copy">
          <div className="cgn-detail-labels">
            <span className="cgn-detail-category">
              <FolderOpen size={14} />
              {categoryName}
            </span>

            {canManage && (
              <span
                className={`cgn-detail-status ${course.status}`}
              >
                {isPublished ? (
                  <CheckCircle2 size={14} />
                ) : (
                  <Clock3 size={14} />
                )}
                {statusLabel}
              </span>
            )}
          </div>

          <h1>{course.title}</h1>

          <p className="cgn-detail-summary">
            {course.description ||
              "Khóa học chưa có phần giới thiệu."}
          </p>

          <div className="cgn-detail-author">
            <div className="cgn-detail-avatar">
              {instructorAvatar ? (
                <img
                  src={instructorAvatar}
                  alt=""
                />
              ) : (
                getInitial(instructorName)
              )}
            </div>

            <div>
              <small>Giảng viên</small>
              <strong>
                {instructorName}
              </strong>
            </div>
          </div>

          {tagNames.length > 0 && (
            <div className="cgn-detail-tags">
              {tagNames.map((name) => (
                <span key={name}>
                  <Tag size={12} />
                  {name}
                </span>
              ))}
            </div>
          )}

          {renderMainActions()}
        </div>

        <div className="cgn-detail-hero-side">
          <div className="cgn-detail-cover">
            {course.coverImageUrl ? (
              <img
                src={course.coverImageUrl}
                alt={course.title}
              />
            ) : (
              <div className="cgn-detail-cover-empty">
                <BookOpen
                  size={64}
                  strokeWidth={1.4}
                />
              </div>
            )}
          </div>

          <div className="cgn-detail-price">
            <span>Học phí</span>
            <strong>{coursePrice}</strong>
          </div>
        </div>
      </section>

      {/* CONTENT */}

      <div className="cgn-detail-grid">
        <main className="cgn-detail-main">
          <section className="cgn-detail-section">
            <div className="cgn-detail-section-heading">
              <h2>Giới thiệu khóa học</h2>
            </div>

            <div className="cgn-detail-panel">
              <div className="cgn-detail-description">
                {course.description ? (
                  course.description
                    .split(/\r?\n/)
                    .map((line, index) =>
                      line.trim() ? (
                        <p key={index}>
                          {line}
                        </p>
                      ) : (
                        <div
                          key={index}
                          className="cgn-detail-paragraph-gap"
                        />
                      )
                    )
                ) : (
                  <p className="cgn-detail-muted">
                    Chưa có mô tả khóa học.
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* CURRICULUM */}

          <section
            id="course-curriculum"
            className="cgn-detail-section"
          >
            <div className="cgn-detail-section-heading">
              <h2>Nội dung khóa học</h2>

              {isOwner && (
                <p>
                  Xem và quản lý chương,
                  bài học của bạn.
                </p>
              )}
            </div>

            {canManage ? (
              <div className="cgn-detail-curriculum">
                <Curriculum
                  courseId={getId(course)}
                  editable={canEdit}
                  reviewing={reviewing}
                  canReview={reviewing && isAdmin}
                />
              </div>
            ) : (
              <div className="cgn-detail-panel">
                <div className="cgn-detail-learning">
                  <div className="cgn-detail-learning-icon">
                    <Layers3 size={24} />
                  </div>

                  <div>
                    <h3>
                      Chương trình học
                    </h3>

                    <p>
                      {canAccess
                        ? "Bạn đã đăng ký khóa học và có thể truy cập các bài học."
                        : "Đăng ký khóa học để truy cập video và tài liệu học tập."}
                    </p>

                    {canAccess && (
                      <Link
                        to={`/learn/${id}`}
                        className="cgn-detail-btn primary"
                      >
                        <PlayCircle size={17} />
                        Bắt đầu học
                        <ArrowRight size={16} />
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            )}
          </section>
        </main>

        {/* SIDEBAR */}

        <aside className="cgn-detail-aside">
          <section className="cgn-detail-info-card">
            <h2>Thông tin khóa học</h2>

            <div className="cgn-detail-fact">
              <span className="cgn-detail-fact-icon">
                <FolderOpen size={19} />
              </span>
              <div>
                <small>Danh mục</small>
                <strong>
                  {categoryName}
                </strong>
              </div>
            </div>

            <div className="cgn-detail-fact">
              <span className="cgn-detail-fact-icon">
                <UserRound size={19} />
              </span>
              <div>
                <small>Giảng viên</small>
                <strong>
                  {instructorName}
                </strong>
              </div>
            </div>

            <div className="cgn-detail-fact">
              <span className="cgn-detail-fact-icon">
                <GraduationCap size={19} />
              </span>
              <div>
                <small>Học phí</small>
                <strong>
                  {coursePrice}
                </strong>
              </div>
            </div>

            {canManage && (
              <div className="cgn-detail-fact">
                <span className="cgn-detail-fact-icon">
                  <CheckCircle2 size={19} />
                </span>
                <div>
                  <small>Trạng thái</small>
                  <strong>
                    {statusLabel}
                  </strong>
                </div>
              </div>
            )}
          </section>

          {canManage && (
            <section className="cgn-detail-manage-card">
              <h3>
                {isAdmin
                  ? "Kiểm tra nội dung"
                  : "Quản lý nội dung"}
              </h3>

              <p>
                {isAdmin
                  ? "Xem chương, bài học và nội dung giảng dạy của khóa học."
                  : "Quản lý thông tin và nội dung khóa học của bạn."}
              </p>

              {canEdit && (
                <Link
                  to={`/courses/${id}/edit`}
                  className="cgn-detail-manage-link"
                >
                  <Pencil size={16} />
                  Chỉnh sửa thông tin
                  <ArrowRight size={16} />
                </Link>
              )}

              <a
                href="#course-curriculum"
                className="cgn-detail-manage-link"
              >
                <BookOpen size={16} />
                {isAdmin
                  ? "Xem chương và bài học"
                  : "Xem nội dung khóa học"}
                <ArrowRight size={16} />
              </a>
            </section>
          )}

          <Link
            to={backPath}
            className="cgn-detail-back"
          >
            <ArrowLeft size={16} />
            Quay lại danh sách khóa học
          </Link>
        </aside>
      </div>
    </div>
  );
}
