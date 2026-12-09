
import {
  useEffect,
  useMemo,
  useState,
} from "react";

import { Link } from "react-router-dom";

import { getErrorMessage } from "../api/client";

import {
  categoryApi,
  courseApi,
  tagApi,
} from "../api/services";

import { useAuth } from "../context/auth-context";

import {
  COURSE_STATUS_LABELS,
  formatPrice,
} from "../utils/constants";

import Alert from "../components/Alert";

import "./AdminWorkspace.css";

// ============================================================
// HELPERS
// ============================================================

const getTotal = (
  response,
  rows = []
) =>
  response?.pagination?.total ??
  response?.data?.length ??
  rows.length;

const getCourseListPath = (role) => {
  if (role === "admin") {
    return "/manage-courses";
  }

  if (role === "instructor") {
    return "/my-courses";
  }

  return "/courses";
};

const getGreeting = (role) => {
  switch (role) {
    case "admin":
      return "Quản trị hệ thống";

    case "instructor":
      return "Không gian giảng viên";

    default:
      return "Không gian học tập";
  }
};

// ============================================================
// DASHBOARD
// ============================================================

export default function DashboardPage() {
  const { user } = useAuth();

  const [data, setData] = useState({
    courses: [],
    courseTotal: 0,
    categoryTotal: 0,
    tagTotal: 0,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // ----------------------------------------------------------
  // LOAD DASHBOARD DATA
  // ----------------------------------------------------------

  useEffect(() => {
    let alive = true;

    const load = async () => {
      setLoading(true);
      setError("");

      try {
        // Instructor xem khóa học của chính mình.
        // Admin và Student giữ API danh sách hiện tại.
        const courseRequest =
          user.role === "instructor"
            ? courseApi.mine({
                page: 1,
                limit: 5,
              })
            : courseApi.list({
                page: 1,
                limit: 5,
              });

        const requests = [courseRequest];

        // Giữ nguyên điều kiện API danh mục.
        if (user.role !== "instructor") {
          requests.push(
            categoryApi.list({
              page: 1,
              limit: 1,
            })
          );
        }

        // Admin được xem thống kê thẻ khóa học.
        if (user.role === "admin") {
          requests.push(
            tagApi.list({
              page: 1,
              limit: 1,
            })
          );
        }

        const results = await Promise.all(
          requests
        );

        if (!alive) return;

        const courseRes = results[0];

        const categoryRes =
          user.role !== "instructor"
            ? results[1]
            : null;

        const tagRes =
          user.role === "admin"
            ? results[2]
            : null;

        setData({
          courses:
            courseRes.data || [],

          courseTotal: getTotal(
            courseRes,
            courseRes.data || []
          ),

          categoryTotal: categoryRes
            ? getTotal(
                categoryRes,
                categoryRes.data || []
              )
            : 0,

          tagTotal: tagRes
            ? getTotal(
                tagRes,
                tagRes.data || []
              )
            : 0,
        });
      } catch (err) {
        if (alive) {
          setError(
            getErrorMessage(
              err,
              "Không thể tải dữ liệu tổng quan."
            )
          );
        }
      } finally {
        if (alive) {
          setLoading(false);
        }
      }
    };

    load();

    return () => {
      alive = false;
    };
  }, [user.role]);

  // ----------------------------------------------------------
  // STATS THEO VAI TRÒ
  // ----------------------------------------------------------

  const stats = useMemo(() => {
    // ADMIN
    if (user.role === "admin") {
      return [
        {
          label: "Tổng khóa học",
          value: data.courseTotal,
          note: "Trong hệ thống",
          icon: "▤",
        },
        {
          label: "Danh mục",
          value: data.categoryTotal,
          note: "Dữ liệu phân loại",
          icon: "▧",
        },
        {
          label: "Thẻ khóa học",
          value: data.tagTotal,
          note: "Tags đang quản lý",
          icon: "◇",
        },
      ];
    }

    // INSTRUCTOR
    if (user.role === "instructor") {
      const publishedCount =
        data.courses.filter(
          (course) =>
            course.status === "published"
        ).length;

      const draftCount =
        data.courses.filter(
          (course) =>
            course.status === "draft"
        ).length;

      return [
        {
          label: "Khóa học của tôi",
          value: data.courseTotal,
          note: "Tổng số khóa học",
          icon: "▤",
        },
        {
          label: "Đã xuất bản",
          value: publishedCount,
          note: "Trong 5 khóa học gần nhất",
          icon: "✓",
        },
        {
          label: "Bản nháp",
          value: draftCount,
          note: "Trong 5 khóa học gần nhất",
          icon: "✎",
        },
      ];
    }

    // STUDENT
    return [
      {
        label: "Khóa học hiện có",
        value: data.courseTotal,
        note: "Khóa học đã xuất bản",
        icon: "▤",
      },
      {
        label: "Danh mục",
        value: data.categoryTotal,
        note: "Chủ đề học tập",
        icon: "▧",
      },
    ];
  }, [data, user.role]);

  // ----------------------------------------------------------
  // DISPLAY VALUES
  // ----------------------------------------------------------

  const greeting = getGreeting(
    user.role
  );

  const courseListPath =
    getCourseListPath(user.role);

  const displayName =
    user.fullName?.trim().split(/\s+/).slice(-1)[0] ||
    "bạn";

  // ----------------------------------------------------------
  // RENDER
  // ----------------------------------------------------------

  return (
    <div
      className={`dashboard-page ${
        user.role === "admin"
          ? "admin-dashboard"
          : ""
      }`}
    >
      {/* ============================================= */}
      {/* WELCOME BANNER */}
      {/* ============================================= */}

      <section className="welcome-banner">
        <div>
          <span className="eyebrow">
            CGNDEMY WORKSPACE
          </span>

          <h1>
            {greeting}, {displayName}!
          </h1>

          <p>
            Quản lý hoạt động học tập và nội dung
            khóa học của bạn tại một nơi.
          </p>
        </div>

        {/* ART */}

        <div
          className="welcome-art"
          aria-hidden="true"
        >
          <span className="art-orbit orbit-one" />

          <span className="art-orbit orbit-two" />

          <span className="art-core">
            C
          </span>
        </div>

        {/* INSTRUCTOR ACTION */}

        {user.role === "instructor" && (
          <Link
            to="/courses/new"
            className="btn welcome-action"
          >
            ＋ Tạo khóa học
          </Link>
        )}

        {/* STUDENT ACTION */}

        {user.role === "student" && (
          <Link
            to="/courses"
            className="btn welcome-action"
          >
            Khám phá khóa học →
          </Link>
        )}
      </section>

      {/* ============================================= */}
      {/* ALERT */}
      {/* ============================================= */}

      <Alert>{error}</Alert>

      {/* ============================================= */}
      {/* STATS */}
      {/* ============================================= */}

      <div className="section-heading">
        <div>
          <span className="eyebrow">
            OVERVIEW
          </span>

          <h2>
            Tổng quan
          </h2>
        </div>

        <span className="muted small">
          Dữ liệu từ hệ thống
        </span>
      </div>

      <div className="stats-grid">
        {stats.map((stat) => (
          <article
            className="stat-card"
            key={stat.label}
          >
            <div className="stat-top">
              <span>
                {stat.label}
              </span>

              <span className="stat-icon">
                {stat.icon}
              </span>
            </div>

            <strong>
              {loading
                ? "—"
                : stat.value}
            </strong>

            <small>
              {stat.note}
            </small>
          </article>
        ))}
      </div>

      {/* ============================================= */}
      {/* RECENT COURSES */}
      {/* ============================================= */}

      <section className="dashboard-panel">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">
              CONTENT
            </span>

            <h2>
              {user.role === "instructor"
                ? "Khóa học gần đây"
                : "Khóa học mới nhất"}
            </h2>
          </div>

          <Link
            to={courseListPath}
            className="text-link"
          >
            Xem tất cả
            <span>→</span>
          </Link>
        </div>

        {/* LOADING */}

        {loading ? (
          <div className="skeleton-list">
            <i />
            <i />
            <i />
          </div>
        ) : data.courses.length === 0 ? (
          // EMPTY STATE
          <div className="empty-state">
            <div className="empty-icon">
              ▤
            </div>

            <strong>
              Chưa có khóa học nào
            </strong>

            <p>
              {user.role === "instructor"
                ? "Bắt đầu bằng cách tạo khóa học đầu tiên của bạn."
                : "Hiện chưa có khóa học phù hợp để hiển thị."}
            </p>

            {user.role === "instructor" && (
              <Link
                className="btn btn-primary"
                to="/courses/new"
              >
                Tạo khóa học
              </Link>
            )}
          </div>
        ) : (
          // COURSE LIST
          <div className="dashboard-course-list">
            {data.courses.map((course) => (
              <Link
                to={`/courses/${course._id}`}
                className="dashboard-course-row"
                key={course._id}
              >
                {/* COVER */}

                <div className="mini-course-cover">
                  {course.coverImageUrl ? (
                    <img
                      src={course.coverImageUrl}
                      alt=""
                    />
                  ) : (
                    <span>
                      {course.title?.charAt(0)}
                    </span>
                  )}
                </div>

                {/* COURSE INFO */}

                <div className="dashboard-course-info">
                  <strong>
                    {course.title}
                  </strong>

                  <small>
                    {course.category?.name ||
                      "Chưa phân loại"}
                  </small>
                </div>

                {/* STATUS */}

                <span
                  className={`badge status-${course.status}`}
                >
                  {COURSE_STATUS_LABELS[
                    course.status
                  ] || course.status}
                </span>

                {/* PRICE */}

                <strong className="course-row-price">
                  {formatPrice(course.price)}
                </strong>

                <span className="row-arrow">
                  →
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* ============================================= */}
      {/* QUICK LINKS */}
      {/* ============================================= */}

      <section className="quick-links">
        <div>
          <span className="eyebrow">
            SHORTCUTS
          </span>

          <h2>
            Truy cập nhanh
          </h2>
        </div>

        <div className="quick-link-grid">
          {(
            user.role === "admin"
              ? [
                  {
                    to: "/manage-courses",
                    title: "Quản lý khóa học",
                    desc: "Theo dõi và quản trị nội dung",
                    icon: "▤",
                  },
                  {
                    to: "/categories",
                    title: "Danh mục",
                    desc: "Tổ chức chủ đề khóa học",
                    icon: "▧",
                  },
                  {
                    to: "/tags",
                    title: "Thẻ khóa học",
                    desc: "Quản lý tag và phân loại",
                    icon: "◇",
                  },
                ]
              : user.role === "instructor"
                ? [
                    {
                      to: "/my-courses",
                      title: "Khóa học của tôi",
                      desc: "Quản lý nội dung giảng dạy",
                      icon: "▤",
                    },
                    {
                      to: "/courses/new",
                      title: "Tạo khóa học",
                      desc: "Xây dựng khóa học mới",
                      icon: "＋",
                    },
                    {
                      to: "/profile",
                      title: "Hồ sơ cá nhân",
                      desc: "Thông tin tài khoản",
                      icon: "◉",
                    },
                  ]
                : [
                    {
                      to: "/courses",
                      title: "Khám phá khóa học",
                      desc: "Tìm nội dung muốn học",
                      icon: "▤",
                    },
                    {
                      to: "/categories",
                      title: "Danh mục",
                      desc: "Khám phá theo chủ đề",
                      icon: "▧",
                    },
                    {
                      to: "/profile",
                      title: "Tài khoản",
                      desc: "Thông tin cá nhân",
                      icon: "◉",
                    },
                  ]
          ).map((item) => (
            <Link
              to={item.to}
              className="quick-link-card"
              key={item.to}
            >
              <span className="quick-icon">
                {item.icon}
              </span>

              <span>
                <strong>
                  {item.title}
                </strong>

                <small>
                  {item.desc}
                </small>
              </span>

              <b>↗</b>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
