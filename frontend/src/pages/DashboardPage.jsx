
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  BookOpen,
  BookOpenCheck,
  CheckCircle2,
  Clock3,
  FolderOpen,
  GraduationCap,
  Layers3,
  Plus,
  Search,
  ArrowRight,
  AlertCircle,
  RefreshCw,
  Tags,
  Users,
  ShoppingBag,
  UserRound,
  Heart,
  ListChecks,
} from "lucide-react";

import { getErrorMessage } from "../api/client";

import {
  categoryApi,
  courseApi,
  discoveryApi,
  enrollmentApi,
  tagApi,
} from "../api/services";

import { useAuth } from "../context/auth-context";

import {
  COURSE_STATUS_LABELS,
  formatPrice,
} from "../utils/constants";

import Alert from "../components/Alert";

import "./DashboardPage.css";
import AdminDashboardPage from "./AdminDashboardPage";

// ============================================================
// HELPERS
// ============================================================

const getRows = (response) => {
  const value = response?.data;

  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.items)) return value.items;
  if (Array.isArray(value?.courses)) return value.courses;
  if (Array.isArray(value?.enrollments)) {
    return value.enrollments;
  }

  return [];
};

const getTotal = (response) => {
  const total =
    response?.pagination?.total ??
    response?.data?.pagination?.total ??
    response?.data?.total;

  return typeof total === "number"
    ? total
    : getRows(response).length;
};

const initialData = {
  courses: [],
  enrollments: [],
  courseTotal: 0,
  publishedTotal: 0,
  draftTotal: 0,
  categoryTotal: 0,
  tagTotal: 0,
  enrollmentTotal: 0,
  activeEnrollmentTotal: 0,
};

const formatNumber = (value) =>
  new Intl.NumberFormat("vi-VN").format(value ?? 0);

const getCourseId = (course) =>
  course?._id || course?.id;

const getCourseRoute = (role, courseId) => {
  if (role === "instructor") {
    return `/courses/${courseId}/edit`;
  }

  return `/courses/${courseId}`;
};

const getQuickLinks = (role) => {
  if (role === "admin") {
    return [
      {
        to: "/manage-courses",
        title: "Quản lý khóa học",
        description: "Quản lý nội dung và trạng thái",
        icon: BookOpen,
      },
      {
        to: "/instructors",
        title: "Giảng viên",
        description: "Thông tin và tài khoản giảng viên",
        icon: Users,
      },
      {
        to: "/categories",
        title: "Danh mục",
        description: "Quản lý danh mục khóa học",
        icon: FolderOpen,
      },
      {
        to: "/tags",
        title: "Thẻ khóa học",
        description: "Tổ chức và phân loại khóa học",
        icon: Tags,
      },
      {
        to: "/enrollments",
        title: "Đăng ký học",
        description: "Theo dõi đăng ký của học viên",
        icon: ListChecks,
      },
      {
        to: "/manage-orders",
        title: "Đơn hàng",
        description: "Theo dõi và quản lý đơn hàng",
        icon: ShoppingBag,
      },
    ];
  }

  if (role === "instructor") {
    return [
      {
        to: "/my-courses",
        title: "Khóa học của tôi",
        description: "Quản lý các khóa học đang có",
        icon: BookOpen,
      },
      {
        to: "/courses/new",
        title: "Tạo khóa học",
        description: "Bắt đầu xây dựng khóa học mới",
        icon: Plus,
      },
      {
        to: "/profile",
        title: "Hồ sơ giảng viên",
        description: "Cập nhật thông tin chuyên môn",
        icon: UserRound,
      },
    ];
  }

  return [
    {
      to: "/my-learning",
      title: "Khóa học của tôi",
      description: "Xem các khóa học đã đăng ký",
      icon: BookOpenCheck,
    },
    {
      to: "/courses",
      title: "Khám phá khóa học",
      description: "Tìm khóa học phù hợp với bạn",
      icon: Search,
    },
    {
      to: "/orders",
      title: "Đơn hàng",
      description: "Kiểm tra lịch sử mua khóa học",
      icon: ShoppingBag,
    },
    {
      to: "/wishlist",
      title: "Yêu thích",
      description: "Những khóa học bạn đã lưu",
      icon: Heart,
    },
    {
      to: "/profile",
      title: "Tài khoản",
      description: "Quản lý thông tin cá nhân",
      icon: UserRound,
    },
  ];
};

// ============================================================
// COURSE ITEM
// ============================================================

function CourseRow({
  course,
  to,
  statusLabel,
  status,
  showPrice = true,
}) {
  const title = course?.title || "Khóa học";

  return (
    <Link to={to} className="cgn-dash-course">
      <div className="cgn-dash-course-cover">
        {course?.coverImageUrl ? (
          <img
            src={course.coverImageUrl}
            alt={title}
            loading="lazy"
          />
        ) : (
          <BookOpen size={23} strokeWidth={1.8} />
        )}
      </div>

      <div className="cgn-dash-course-info">
        <strong>{title}</strong>

        <span>
          {course?.category?.name ||
            "Khóa học CGNdemy"}
        </span>
      </div>

      {statusLabel && (
        <span
          className={`cgn-dash-status cgn-dash-status-${status || "default"}`}
        >
          {statusLabel}
        </span>
      )}

      {showPrice && (
        <strong className="cgn-dash-course-price">
          {formatPrice(course?.price ?? 0)}
        </strong>
      )}

      <ArrowRight
        size={17}
        className="cgn-dash-course-arrow"
      />
    </Link>
  );
}

// ============================================================
// EMPTY STATE
// ============================================================

function EmptyCourses({ role }) {
  const isInstructor = role === "instructor";
  const isStudent = role === "student";

  return (
    <div className="cgn-dash-empty">
      <div className="cgn-dash-empty-icon">
        <BookOpen size={27} />
      </div>

      <h3>
        {isStudent
          ? "Bạn chưa đăng ký khóa học nào"
          : isInstructor
            ? "Bạn chưa có khóa học nào"
            : "Chưa có khóa học"}
      </h3>

      <p>
        {isStudent
          ? "Khám phá các khóa học và bắt đầu học ngay hôm nay."
          : isInstructor
            ? "Tạo khóa học đầu tiên để bắt đầu giảng dạy."
            : "Các khóa học mới sẽ xuất hiện tại đây."}
      </p>

      {(isStudent || isInstructor) && (
        <Link
          to={isStudent ? "/courses" : "/courses/new"}
          className="cgn-dash-button cgn-dash-button-primary"
        >
          {isStudent
            ? "Khám phá khóa học"
            : "Tạo khóa học"}
          <ArrowRight size={16} />
        </Link>
      )}
    </div>
  );
}

// ============================================================
// DASHBOARD
// ============================================================

export default function DashboardPage() {
  const { user } = useAuth();

  return user?.role === "admin"
    ? <AdminDashboardPage />
    : <LearningDashboardPage />;
}

function LearningDashboardPage() {
  const { user } = useAuth();

  const role = user?.role || "student";

  const [data, setData] = useState(initialData);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // ==========================================================
  // FETCH DATA
  // ==========================================================

  useEffect(() => {
    let active = true;

    const loadDashboard = async () => {
      setLoading(true);
      setError("");

      try {
        let result = { ...initialData };

        if (role === "admin") {
          const [
            courseResponse,
            categoryResponse,
            tagResponse,
          ] = await Promise.all([
            courseApi.list({ page: 1, limit: 5 }),
            categoryApi.list({ page: 1, limit: 1 }),
            tagApi.list({ page: 1, limit: 1 }),
          ]);

          result = {
            ...initialData,
            courses: getRows(courseResponse),
            courseTotal: getTotal(courseResponse),
            categoryTotal: getTotal(categoryResponse),
            tagTotal: getTotal(tagResponse),
          };
        } else if (role === "instructor") {
          const [
            coursesResponse,
            publishedResponse,
            draftResponse,
          ] = await Promise.all([
            courseApi.mine({ page: 1, limit: 5 }),
            courseApi.mine({
              page: 1,
              limit: 1,
              status: "published",
            }),
            courseApi.mine({
              page: 1,
              limit: 1,
              status: "draft",
            }),
          ]);

          result = {
            ...initialData,
            courses: getRows(coursesResponse),
            courseTotal: getTotal(coursesResponse),
            publishedTotal: getTotal(publishedResponse),
            draftTotal: getTotal(draftResponse),
          };
        } else {
          const [
            enrollmentResponse,
            activeResponse,
            discoveryResponse,
          ] = await Promise.all([
            enrollmentApi.mine({
              page: 1,
              limit: 5,
            }),
            enrollmentApi.mine({
              page: 1,
              limit: 1,
              status: "active",
            }),
            discoveryApi.list({
              page: 1,
              limit: 5,
            }),
          ]);

          result = {
            ...initialData,
            enrollments: getRows(enrollmentResponse),
            enrollmentTotal: getTotal(enrollmentResponse),
            activeEnrollmentTotal: getTotal(activeResponse),
            courses: getRows(discoveryResponse),
            courseTotal: getTotal(discoveryResponse),
          };
        }

        if (active) {
          setData(result);
        }
      } catch (err) {
        if (active) {
          setError(
            getErrorMessage(
              err,
              "Không thể tải thông tin tổng quan."
            )
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadDashboard();

    return () => {
      active = false;
    };
  }, [role]);

  // ==========================================================
  // STATISTICS
  // ==========================================================

  const stats = useMemo(() => {
    if (role === "admin") {
      return [
        {
          label: "Tổng khóa học",
          value: data.courseTotal,
          description: "Khóa học trên hệ thống",
          icon: BookOpen,
        },
        {
          label: "Danh mục",
          value: data.categoryTotal,
          description: "Danh mục khóa học",
          icon: Layers3,
        },
        {
          label: "Thẻ khóa học",
          value: data.tagTotal,
          description: "Thẻ phân loại",
          icon: Tags,
        },
      ];
    }

    if (role === "instructor") {
      return [
        {
          label: "Tổng khóa học",
          value: data.courseTotal,
          description: "Khóa học của bạn",
          icon: BookOpen,
        },
        {
          label: "Đã xuất bản",
          value: data.publishedTotal,
          description: "Khóa học đang công khai",
          icon: CheckCircle2,
        },
        {
          label: "Bản nháp",
          value: data.draftTotal,
          description: "Khóa học chưa xuất bản",
          icon: Clock3,
        },
      ];
    }

    return [
      {
        label: "Đã đăng ký",
        value: data.enrollmentTotal,
        description: "Tổng khóa học đã đăng ký",
        icon: GraduationCap,
      },
      {
        label: "Đang học",
        value: data.activeEnrollmentTotal,
        description: "Khóa học đang có quyền học",
        icon: BookOpenCheck,
      },
      {
        label: "Khóa học công khai",
        value: data.courseTotal,
        description: "Khóa học có thể khám phá",
        icon: Search,
      },
    ];
  }, [data, role]);

  const displayName =
    role === "admin"
      ? user?.fullName || "Quản trị viên"
      : user?.fullName
          ?.trim()
          .split(/\s+/)
          .slice(-1)[0] || "bạn";

  const quickLinks = getQuickLinks(role);

  const isStudent = role === "student";

  const recentItems = isStudent
    ? data.enrollments
    : data.courses;

  const listPath =
    role === "admin"
      ? "/manage-courses"
      : role === "instructor"
        ? "/my-courses"
        : "/my-learning";

  const recentTitle =
    role === "admin"
      ? "Khóa học mới nhất"
      : role === "instructor"
        ? "Khóa học gần đây"
        : "Khóa học đã đăng ký gần đây";

  const greeting =
    role === "admin"
      ? `Xin chào, ${displayName}!`
      : role === "instructor"
        ? `Chào mừng trở lại, ${displayName}!`
        : `Hôm nay bạn muốn học gì, ${displayName}?`;

  const greetingDescription =
    role === "admin"
      ? "Quản lý khóa học, danh mục và các hoạt động của CGNdemy."
      : role === "instructor"
        ? "Quản lý khóa học và phát triển nội dung giảng dạy của bạn."
        : "Tiếp tục những khóa học yêu thích và khám phá kiến thức mới.";

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <div
      className={`cgn-dash cgn-dash-${role}`}
    >
      {/* WELCOME */}

      <section className="cgn-dash-hero">
        <div className="cgn-dash-hero-content">
          <div className="cgn-dash-hero-mark">
            {role === "admin" ? (
              <Layers3 size={21} />
            ) : role === "instructor" ? (
              <BookOpen size={21} />
            ) : (
              <GraduationCap size={21} />
            )}
          </div>

          <h1>{greeting}</h1>
          <p>{greetingDescription}</p>

          <Link
            to={
              role === "admin"
                ? "/manage-courses"
                : role === "instructor"
                  ? "/courses/new"
                  : "/courses"
            }
            className="cgn-dash-hero-action"
          >
            {role === "admin"
              ? "Quản lý khóa học"
              : role === "instructor"
                ? "Tạo khóa học"
                : "Khám phá khóa học"}

            <ArrowRight size={17} />
          </Link>
        </div>

        <div
          className="cgn-dash-hero-decoration"
          aria-hidden="true"
        >
          <div className="cgn-dash-hero-circle">
            {role === "admin" ? (
              <Layers3 size={58} strokeWidth={1.3} />
            ) : role === "instructor" ? (
              <BookOpen size={58} strokeWidth={1.3} />
            ) : (
              <GraduationCap size={62} strokeWidth={1.3} />
            )}
          </div>
        </div>
      </section>

      <Alert>{error}</Alert>

      {/* OVERVIEW — TITLE OUTSIDE CARDS */}

      <section className="cgn-dash-section">
        <div className="cgn-dash-section-heading">
          <h2>Tổng quan</h2>
        </div>

        <div className="cgn-dash-stats">
          {stats.map((stat) => {
            const Icon = stat.icon;

            return (
              <article
                className="cgn-dash-stat-card"
                key={stat.label}
              >
                <div className="cgn-dash-stat-top">
                  <span>{stat.label}</span>
                  <div className="cgn-dash-stat-icon">
                    <Icon size={21} />
                  </div>
                </div>

                <strong>
                  {loading || error
                    ? "—"
                    : formatNumber(stat.value)}
                </strong>

                <p>{stat.description}</p>
              </article>
            );
          })}
        </div>
      </section>

      {/* COURSES — TITLE OUTSIDE WHITE PANEL */}

      <section className="cgn-dash-section">
        <div className="cgn-dash-section-heading">
          <h2>{recentTitle}</h2>

          <Link
            to={listPath}
            className="cgn-dash-section-link"
          >
            Xem tất cả
            <ArrowRight size={16} />
          </Link>
        </div>

        <div className="cgn-dash-panel">
          {loading ? (
            <div className="cgn-dash-loading">
              <RefreshCw
                className="cgn-dash-spin"
                size={22}
              />
              <span>Đang tải khóa học...</span>
            </div>
          ) : error ? (
            <div className="cgn-dash-empty">
              <AlertCircle size={28} />
              <h3>Không thể tải khóa học</h3>
              <p>Vui lòng thử lại sau.</p>
            </div>
          ) : recentItems.length === 0 ? (
            <EmptyCourses role={role} />
          ) : (
            <div className="cgn-dash-course-list">
              {recentItems.map((item) => {
                const course = isStudent
                  ? item.course
                  : item;

                const courseId = getCourseId(course);

                if (!courseId) return null;

                const status = isStudent
                  ? item.status
                  : course.status;

                const statusLabel = isStudent
                  ? status === "active"
                    ? "Đang học"
                    : status === "refunded"
                      ? "Đã hoàn tiền"
                      : "Đã thu hồi"
                  : COURSE_STATUS_LABELS[status] ||
                    status;

                const to = isStudent
                  ? status === "active"
                    ? `/learn/${courseId}`
                    : `/courses/${courseId}`
                  : getCourseRoute(role, courseId);

                return (
                  <CourseRow
                    key={
                      (isStudent
                        ? item._id || item.id
                        : courseId) || courseId
                    }
                    course={course}
                    to={to}
                    status={status}
                    statusLabel={statusLabel}
                    showPrice={!isStudent}
                  />
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* STUDENT DISCOVERY */}

      {isStudent &&
        !loading &&
        !error &&
        data.courses.length > 0 && (
          <section className="cgn-dash-section">
            <div className="cgn-dash-section-heading">
              <h2>Khám phá khóa học</h2>

              <Link
                to="/courses"
                className="cgn-dash-section-link"
              >
                Xem tất cả
                <ArrowRight size={16} />
              </Link>
            </div>

            <div className="cgn-dash-panel">
              <div className="cgn-dash-course-list">
                {data.courses.map((course) => {
                  const courseId = getCourseId(course);

                  if (!courseId) return null;

                  return (
                    <CourseRow
                      key={courseId}
                      course={course}
                      to={`/courses/${courseId}`}
                    />
                  );
                })}
              </div>
            </div>
          </section>
        )}

      {/* QUICK ACCESS — TITLE OUTSIDE CARDS */}

      <section className="cgn-dash-section">
        <div className="cgn-dash-section-heading">
          <h2>Truy cập nhanh</h2>
        </div>

        <div className="cgn-dash-quick-grid">
          {quickLinks.map((item) => {
            const Icon = item.icon;

            return (
              <Link
                key={item.to}
                to={item.to}
                className="cgn-dash-quick-card"
              >
                <div className="cgn-dash-quick-icon">
                  <Icon size={22} />
                </div>

                <div className="cgn-dash-quick-content">
                  <strong>{item.title}</strong>
                  <span>{item.description}</span>
                </div>

                <ArrowRight
                  size={17}
                  className="cgn-dash-quick-arrow"
                />
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
