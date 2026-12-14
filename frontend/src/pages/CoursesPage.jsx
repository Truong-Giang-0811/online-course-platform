
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import {
  BookOpen,
  CheckCircle2,
  Clock3,
  Eye,
  EyeOff,
  FilterX,
  FolderOpen,
  Pencil,
  Plus,
  Search,
  RefreshCw,
  UserRound,
  Users,
  ArrowRight,
} from "lucide-react";

import { getErrorMessage } from "../api/client";

import {
  categoryApi,
  courseApi,
  instructorApi,
  instructorStudentsApi,
} from "../api/services";

import { useAuth } from "../context/auth-context";

import {
  formatPrice,
  getCoursePublicationAction,
  getCourseStatusLabel,
  isEditableCourseStatus,
} from "../utils/constants";

import Alert from "../components/Alert";
import Pagination from "../components/Pagination";

import "./CoursesPage.css";

// ============================================================
// CONSTANTS
// ============================================================

const PAGE_SIZE = 9;

const initialFilters = {
  keyword: "",
  category: "",
  status: "",
  instructor: "",
  page: 1,
};

// ============================================================
// HELPERS
// ============================================================

const getId = (value) => {
  if (!value) return "";

  if (typeof value === "string") {
    return value;
  }

  return String(value._id || value.id || "");
};

const getRows = (response) => {
  if (Array.isArray(response?.data)) {
    return response.data;
  }

  if (Array.isArray(response?.data?.items)) {
    return response.data.items;
  }

  return [];
};

const getTotal = (response) =>
  Number(
    response?.pagination?.total ??
      response?.data?.length ??
      0
  );

// ============================================================
// COURSE CARD
// ============================================================

function CourseCard({
  course,
  isAdmin,
  isInstructor,
  busy,
  studentCount,
  studentCountLoading,
  onTogglePublish,
}) {
  const courseId = getId(course);

  const isPublished =
    course.status === "published";

  const publicationAction =
    getCoursePublicationAction(course.status);

  const canEdit =
    !isAdmin &&
    isEditableCourseStatus(course.status);

  const needsReview =
    isAdmin &&
    course.status === "pending" &&
    course.moderationStatus === "needs_review";

  return (
    <article className="cgn-manage-course-card">
      {/* COVER IMAGE */}

      <Link
        to={`/courses/${courseId}`}
        className="cgn-manage-course-cover"
        aria-label={`Xem chi tiết ${course.title}`}
      >
        {course.coverImageUrl ? (
          <img
            src={course.coverImageUrl}
            alt={course.title}
            loading="lazy"
          />
        ) : (
          <div className="cgn-manage-course-cover-empty">
            <BookOpen size={38} />
          </div>
        )}

        <span
          className={`cgn-manage-course-status ${course.status}`}
        >
          {isPublished ? (
            <CheckCircle2 size={13} />
          ) : (
            <Clock3 size={13} />
          )}

          {getCourseStatusLabel(course)}
        </span>
      </Link>

      {/* COURSE CONTENT */}

      <div className="cgn-manage-course-content">
        <span className="cgn-manage-course-category">
          {course.category?.name || "Chưa phân loại"}
        </span>

        <h3>
          <Link to={`/courses/${courseId}`}>
            {course.title}
          </Link>
        </h3>

        {/* ADMIN: INSTRUCTOR INFORMATION */}

        {isAdmin && (
          <div className="cgn-manage-instructor-name">
            <UserRound size={15} />

            <span>
              Giảng viên:{" "}
              <strong>
                {course.instructor?.fullName ||
                  "Chưa xác định"}
              </strong>
            </span>
          </div>
        )}

        {/* DESCRIPTION */}

        <p className="cgn-manage-course-description">
          {course.description ||
            "Khóa học chưa có phần giới thiệu."}
        </p>

        {/* PRICE */}

        <div className="cgn-manage-course-price">
          {formatPrice(course.price ?? 0)}
        </div>

        {/* INSTRUCTOR: STUDENT COUNT */}

        {isInstructor && (
          <div className="cgn-instructor-student-count">
            <div className="cgn-instructor-student-count-icon">
              <Users size={17} />
            </div>

            <div>
              <strong>
                {studentCountLoading
                  ? "Đang tải..."
                  : studentCount ?? "—"}
              </strong>

              <span>
                học viên đang đăng ký
              </span>
            </div>
          </div>
        )}

        {/* ACTIONS */}

        <div className="cgn-manage-course-actions">
          {/* INSTRUCTOR: VIEW STUDENTS */}

          {isInstructor && (
            <Link
              to={`/my-courses/${courseId}/students`}
              className="cgn-instructor-students-button"
            >
              <Users size={16} />
              Xem học viên
              <ArrowRight size={15} />
            </Link>
          )}

          {/* VIEW / EDIT COURSE */}

          <Link
            to={
              canEdit
                ? `/courses/${courseId}/edit`
                : `/courses/${courseId}`
            }
            className="cgn-manage-edit-button"
          >
            {canEdit ? (
              <Pencil size={16} />
            ) : (
              <Eye size={16} />
            )}

            {canEdit
              ? "Chỉnh sửa"
              : needsReview
                ? "Kiểm duyệt"
                : "Xem chi tiết"}
          </Link>

          {/* PUBLICATION ACTION */}

          <button
            type="button"
            className={`cgn-manage-status-button ${
              publicationAction.withdraw
                ? "unpublish"
                : "publish"
            }`}
            disabled={busy}
            onClick={() => onTogglePublish(course)}
          >
            {busy ? (
              <RefreshCw
                size={16}
                className="cgn-manage-spin"
              />
            ) : publicationAction.withdraw ? (
              <EyeOff size={16} />
            ) : (
              <Eye size={16} />
            )}

            {busy
              ? "Đang xử lý"
              : publicationAction.label}
          </button>
        </div>
      </div>
    </article>
  );
}

// ============================================================
// MAIN PAGE
// ============================================================

export default function CoursesPage({ mine = false }) {
  const { user } = useAuth();

  const isAdmin = user?.role === "admin";

  const isInstructor =
    mine && user?.role === "instructor";

  // ==========================================================
  // STATE: FILTERS
  // ==========================================================

  const [filters, setFilters] = useState({
    ...initialFilters,
  });

  const [keywordInput, setKeywordInput] =
    useState("");

  // ==========================================================
  // STATE: COURSE DATA
  // ==========================================================

  const [categories, setCategories] =
    useState([]);

  const [instructors, setInstructors] =
    useState([]);

  const [courses, setCourses] =
    useState([]);

  const [pagination, setPagination] =
    useState(null);

  const [totals, setTotals] = useState({
    all: 0,
    published: 0,
    draft: 0,
  });

  // ==========================================================
  // STATE: INSTRUCTOR STUDENT STATISTICS
  // ==========================================================

  const [studentOverview, setStudentOverview] =
    useState(null);

  const [
    studentOverviewLoading,
    setStudentOverviewLoading,
  ] = useState(false);

  const [
    studentOverviewError,
    setStudentOverviewError,
  ] = useState("");

  // ==========================================================
  // STATE: UI
  // ==========================================================

  const [loading, setLoading] =
    useState(true);

  const [busyCourseId, setBusyCourseId] =
    useState(null);

  const [reloadKey, setReloadKey] =
    useState(0);

  const [error, setError] =
    useState("");

  const [notice, setNotice] =
    useState("");

  const [
    instructorsError,
    setInstructorsError,
  ] = useState("");

  // ==========================================================
  // LOAD CATEGORIES
  // ==========================================================

  useEffect(() => {
    let cancelled = false;

    const loadCategories = async () => {
      try {
        const response = await categoryApi.list({
          page: 1,
          limit: 50,
          sortBy: "name",
          sortOrder: "asc",
        });

        if (!cancelled) {
          setCategories(getRows(response));
        }
      } catch {
        if (!cancelled) {
          setCategories([]);
        }
      }
    };

    loadCategories();

    return () => {
      cancelled = true;
    };
  }, []);

  // ==========================================================
  // ADMIN: LOAD INSTRUCTOR FILTER
  // ==========================================================

  useEffect(() => {
    if (!isAdmin) return;

    let cancelled = false;

    const loadInstructors = async () => {
      try {
        const results = [];

        let currentPage = 1;
        let totalPages = 1;

        do {
          const response = await instructorApi.list({
            page: currentPage,
            limit: 50,
            sortBy: "fullName",
            sortOrder: "asc",
          });

          if (cancelled) return;

          results.push(...getRows(response));

          totalPages = Math.max(
            1,
            Number(
              response?.pagination?.totalPages
            ) || 1
          );

          currentPage += 1;
        } while (currentPage <= totalPages);

        const unique = [
          ...new Map(
            results.map((item) => [
              getId(item),
              item,
            ])
          ).values(),
        ].filter((item) => getId(item));

        unique.sort((a, b) =>
          (a.fullName || "").localeCompare(
            b.fullName || "",
            "vi"
          )
        );

        if (!cancelled) {
          setInstructors(unique);
          setInstructorsError("");
        }
      } catch (err) {
        if (!cancelled) {
          setInstructorsError(
            getErrorMessage(
              err,
              "Không thể tải danh sách giảng viên."
            )
          );
        }
      }
    };

    loadInstructors();

    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  // ==========================================================
  // LOAD COURSES + COURSE SUMMARY
  // ==========================================================

  useEffect(() => {
    let cancelled = false;

    const loadCourses = async () => {
      setLoading(true);

      try {
        const params = {
          page: filters.page,
          limit: PAGE_SIZE,
        };

        if (filters.keyword) {
          params.keyword = filters.keyword;
        }

        if (filters.category) {
          params.category = filters.category;
        }

        if (filters.status) {
          params.status = filters.status;
        }

        if (isAdmin && filters.instructor) {
          params.instructor = filters.instructor;
        }

        const listRequest = mine
          ? courseApi.mine(params)
          : courseApi.list(params);

        const summaryParams = {
          page: 1,
          limit: 1,
        };

        const summaryRequest = (extra = {}) =>
          mine
            ? courseApi.mine({
                ...summaryParams,
                ...extra,
              })
            : courseApi.list({
                ...summaryParams,
                ...extra,
              });

        const [
          listResponse,
          allResponse,
          publishedResponse,
          draftResponse,
        ] = await Promise.all([
          listRequest,
          summaryRequest(),
          summaryRequest({
            status: "published",
          }),
          summaryRequest({
            status: "draft",
          }),
        ]);

        if (cancelled) return;

        setCourses(getRows(listResponse));

        setPagination(
          listResponse?.pagination || null
        );

        setTotals({
          all: getTotal(allResponse),
          published: getTotal(publishedResponse),
          draft: getTotal(draftResponse),
        });

        setError("");
      } catch (err) {
        if (cancelled) return;

        setCourses([]);
        setPagination(null);

        setError(
          getErrorMessage(
            err,
            "Không thể tải danh sách khóa học."
          )
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadCourses();

    return () => {
      cancelled = true;
    };
  }, [
    filters,
    mine,
    isAdmin,
    reloadKey,
  ]);

  // ==========================================================
  // INSTRUCTOR: LOAD STUDENT STATISTICS
  // ==========================================================

  useEffect(() => {
    if (!isInstructor) return;

    let cancelled = false;

    const loadStudentOverview = async () => {
      setStudentOverviewLoading(true);
      setStudentOverviewError("");

      try {
        const response =
          await instructorStudentsApi.overview();

        if (cancelled) return;

        setStudentOverview(response?.data || null);
        setStudentOverviewError("");
      } catch (err) {
        if (cancelled) return;

        setStudentOverview(null);

        setStudentOverviewError(
          getErrorMessage(
            err,
            "Không thể tải thống kê học viên."
          )
        );
      } finally {
        if (!cancelled) {
          setStudentOverviewLoading(false);
        }
      }
    };

    loadStudentOverview();

    return () => {
      cancelled = true;
    };
  }, [isInstructor, reloadKey]);

  // ==========================================================
  // STUDENT COUNT MAP
  // ==========================================================

  const studentCountMap = useMemo(() => {
    const map = new Map();

    if (!Array.isArray(studentOverview?.courses)) {
      return map;
    }

    studentOverview.courses.forEach((item) => {
      map.set(
        String(item.courseId),
        Number(item.studentCount) || 0
      );
    });

    return map;
  }, [studentOverview]);

  // ==========================================================
  // SEARCH / FILTER / RESET
  // ==========================================================

  const handleSearch = (event) => {
    event.preventDefault();
    setNotice("");

    setFilters((previous) => ({
      ...previous,
      keyword: keywordInput.trim(),
      page: 1,
    }));
  };

  const changeFilter = (key, value) => {
    setNotice("");

    setFilters((previous) => ({
      ...previous,
      [key]: value,
      page: 1,
    }));
  };

  const handleReset = () => {
    setKeywordInput("");
    setFilters({ ...initialFilters });
    setNotice("");

    setReloadKey((value) => value + 1);
  };

  const hasFilters = Boolean(
    filters.keyword ||
      filters.category ||
      filters.status ||
      filters.instructor
  );

  // ==========================================================
  // PUBLISH / UNPUBLISH
  // ==========================================================

  const handleTogglePublish = async (course) => {
    const courseId = getId(course);

    if (!courseId || busyCourseId) {
      return;
    }

    const { withdraw, label } =
      getCoursePublicationAction(course.status);

    const action = label.toLowerCase();

    const confirmed = window.confirm(
      `Bạn có chắc muốn ${action} khóa học "${course.title}"?`
    );

    if (!confirmed) return;

    setBusyCourseId(courseId);
    setError("");
    setNotice("");

    try {
      const response = withdraw
        ? await courseApi.unpublish(courseId)
        : await courseApi.publish(courseId);

      setNotice(
        response?.message || `Đã ${action}.`
      );

      // Tải lại danh sách khóa học và thống kê.
      setReloadKey((value) => value + 1);
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          "Không thể thay đổi trạng thái khóa học."
        )
      );
    } finally {
      setBusyCourseId(null);
    }
  };

  // ==========================================================
  // PAGE INFORMATION
  // ==========================================================

  const pageTitle = isInstructor
    ? "Khóa học của tôi"
    : "Quản lý khóa học";

  const pageDescription = isInstructor
    ? "Tạo, quản lý khóa học và theo dõi học viên của bạn."
    : "Theo dõi và kiểm tra các khóa học trên CGNdemy.";

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <div className="cgn-manage-courses">
      {/* PAGE HEADER */}

      <header className="cgn-manage-header">
        <div>
          <h1>{pageTitle}</h1>
          <p>{pageDescription}</p>
        </div>

        {isInstructor && (
          <Link
            to="/courses/new"
            className="cgn-manage-create-button"
          >
            <Plus size={19} />
            Tạo khóa học
          </Link>
        )}
      </header>

      {/* MESSAGES */}

      <Alert>{error}</Alert>
      <Alert>{instructorsError}</Alert>

      {isInstructor && (
        <Alert>{studentOverviewError}</Alert>
      )}

      <Alert type="success">{notice}</Alert>

      {/* ===================================================
          SUMMARY
          =================================================== */}

      <section className="cgn-manage-summary">
        {/* TOTAL COURSES */}

        <article className="cgn-manage-summary-card">
          <div className="cgn-manage-summary-icon">
            <BookOpen size={21} />
          </div>

          <div>
            <span>Tổng khóa học</span>

            <strong>
              {loading ? "—" : totals.all}
            </strong>
          </div>
        </article>

        {/* PUBLISHED COURSES */}

        <article className="cgn-manage-summary-card">
          <div className="cgn-manage-summary-icon published">
            <CheckCircle2 size={21} />
          </div>

          <div>
            <span>Đã xuất bản</span>

            <strong>
              {loading
                ? "—"
                : totals.published}
            </strong>
          </div>
        </article>

        {/* DRAFT COURSES */}

        <article className="cgn-manage-summary-card">
          <div className="cgn-manage-summary-icon draft">
            <Clock3 size={21} />
          </div>

          <div>
            <span>Bản nháp</span>

            <strong>
              {loading ? "—" : totals.draft}
            </strong>
          </div>
        </article>

        {/* INSTRUCTOR: TOTAL ENROLLMENTS */}

        {isInstructor && (
          <article className="cgn-manage-summary-card">
            <div className="cgn-manage-summary-icon published">
              <Users size={21} />
            </div>

            <div>
              <span>
                Lượt đăng ký đang hoạt động
              </span>

              <strong>
                {studentOverviewLoading
                  ? "—"
                  : studentOverview
                    ? studentOverview.activeEnrollments
                    : "—"}
              </strong>
            </div>
          </article>
        )}

        {/* INSTRUCTOR: UNIQUE STUDENTS */}

        {isInstructor && (
          <article className="cgn-manage-summary-card">
            <div className="cgn-manage-summary-icon">
              <UserRound size={21} />
            </div>

            <div>
              <span>
                Học viên duy nhất
              </span>

              <strong>
                {studentOverviewLoading
                  ? "—"
                  : studentOverview
                    ? studentOverview.uniqueStudents
                    : "—"}
              </strong>
            </div>
          </article>
        )}
      </section>

      {/* ===================================================
          FILTERS
          =================================================== */}

      <section className="cgn-manage-filter-section">
        <form
          className="cgn-manage-filters"
          onSubmit={handleSearch}
        >
          {/* SEARCH */}

          <div className="cgn-manage-search">
            <Search size={19} />

            <input
              type="search"
              aria-label="Tìm kiếm khóa học"
              placeholder="Tìm kiếm khóa học..."
              value={keywordInput}
              onChange={(event) =>
                setKeywordInput(event.target.value)
              }
            />
          </div>

          {/* CATEGORY */}

          <select
            aria-label="Lọc theo danh mục"
            value={filters.category}
            onChange={(event) =>
              changeFilter(
                "category",
                event.target.value
              )
            }
          >
            <option value="">
              Tất cả danh mục
            </option>

            {categories.map((category) => (
              <option
                key={getId(category)}
                value={getId(category)}
              >
                {category.name}
              </option>
            ))}
          </select>

          {/* ADMIN: INSTRUCTOR FILTER */}

          {isAdmin && (
            <select
              aria-label="Lọc theo giảng viên"
              value={filters.instructor}
              onChange={(event) =>
                changeFilter(
                  "instructor",
                  event.target.value
                )
              }
            >
              <option value="">
                Tất cả giảng viên
              </option>

              {instructors.map((instructor) => (
                <option
                  key={getId(instructor)}
                  value={getId(instructor)}
                >
                  {instructor.fullName}

                  {instructor.accountStatus === "locked"
                    ? " (Đã khóa)"
                    : ""}
                </option>
              ))}
            </select>
          )}

          {/* STATUS */}

          <select
            aria-label="Lọc theo trạng thái"
            value={filters.status}
            onChange={(event) =>
              changeFilter(
                "status",
                event.target.value
              )
            }
          >
            <option value="">
              Tất cả trạng thái
            </option>

            <option value="published">
              Đã xuất bản
            </option>

            <option value="draft">
              Bản nháp
            </option>

            <option value="pending">
              Đang chờ kiểm duyệt
            </option>

            <option value="rejected">
              Bị từ chối
            </option>
          </select>

          {/* SEARCH BUTTON */}

          <button
            type="submit"
            className="cgn-manage-search-button"
          >
            Tìm kiếm
          </button>

          {/* RESET FILTER */}

          {hasFilters && (
            <button
              type="button"
              className="cgn-manage-reset-button"
              onClick={handleReset}
              title="Xóa bộ lọc"
              aria-label="Xóa bộ lọc"
            >
              <FilterX size={18} />
            </button>
          )}
        </form>
      </section>

      {/* ===================================================
          LIST HEADER
          =================================================== */}

      <div className="cgn-manage-list-heading">
        <div>
          <h2>Danh sách khóa học</h2>

          {!loading && !error && (
            <p>
              {pagination?.total ?? courses.length} khóa học
            </p>
          )}
        </div>

        <button
          type="button"
          className="cgn-manage-refresh"
          onClick={() =>
            setReloadKey((value) => value + 1)
          }
          disabled={loading || studentOverviewLoading}
          title="Tải lại danh sách"
        >
          <RefreshCw size={17} />
          Làm mới
        </button>
      </div>

      {/* ===================================================
          COURSE GRID
          =================================================== */}

      {loading ? (
        <div className="cgn-manage-loading">
          <RefreshCw
            size={24}
            className="cgn-manage-spin"
          />

          <span>Đang tải khóa học...</span>
        </div>
      ) : error ? (
        <div className="cgn-manage-empty">
          <FolderOpen size={36} />

          <h3>
            Không thể tải danh sách khóa học
          </h3>

          <button
            type="button"
            className="cgn-manage-search-button"
            onClick={() =>
              setReloadKey((value) => value + 1)
            }
          >
            Thử lại
          </button>
        </div>
      ) : courses.length === 0 ? (
        <div className="cgn-manage-empty">
          <div className="cgn-manage-empty-icon">
            <BookOpen size={32} />
          </div>

          <h3>
            {hasFilters
              ? "Không tìm thấy khóa học phù hợp"
              : isInstructor
                ? "Bạn chưa tạo khóa học nào"
                : "Chưa có khóa học nào"}
          </h3>

          <p>
            {hasFilters
              ? "Thử thay đổi từ khóa hoặc bộ lọc."
              : isInstructor
                ? "Tạo khóa học đầu tiên để bắt đầu giảng dạy."
                : "Các khóa học của giảng viên sẽ hiển thị tại đây."}
          </p>

          {hasFilters ? (
            <button
              type="button"
              className="cgn-manage-search-button"
              onClick={handleReset}
            >
              Xóa bộ lọc
            </button>
          ) : isInstructor ? (
            <Link
              to="/courses/new"
              className="cgn-manage-create-button"
            >
              <Plus size={17} />
              Tạo khóa học
            </Link>
          ) : null}
        </div>
      ) : (
        <div className="cgn-manage-course-grid">
          {courses.map((course) => {
            const courseId = getId(course);

            const studentCount =
              studentCountMap.get(courseId);

            return (
              <CourseCard
                key={courseId}
                course={course}
                isAdmin={isAdmin}
                isInstructor={isInstructor}
                busy={busyCourseId === courseId}
                studentCount={studentCount}
                studentCountLoading={
                  studentOverviewLoading
                }
                onTogglePublish={
                  handleTogglePublish
                }
              />
            );
          })}
        </div>
      )}

      {/* PAGINATION */}

      {!loading && !error && (
        <Pagination
          pagination={pagination}
          onChange={(page) => {
            setFilters((previous) => ({
              ...previous,
              page,
            }));

            setNotice("");
          }}
        />
      )}
    </div>
  );
}
