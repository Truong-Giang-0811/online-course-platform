
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft, BookOpen, CheckCircle2, RefreshCw,
  Users, UserRound, CalendarDays
} from "lucide-react";

import { getErrorMessage } from "../api/client";
import { instructorStudentsApi } from "../api/services";
import Alert from "../components/Alert";
import Pagination from "../components/Pagination";
import "./InstructorStudentsPage.css";

const STATUS = {
  active: "Đang học",
  refunded: "Đã hoàn tiền",
  revoked: "Đã thu hồi quyền học",
};

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString("vi-VN");
};

export default function InstructorStudentsPage() {
  const { courseId } = useParams();

  const [course, setCourse] = useState(null);
  const [students, setStudents] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1, limit: 10, total: 0, totalPages: 0
  });

  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("active");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const loadStudents = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await instructorStudentsApi.list(
        courseId,
        { page, limit: 10, status }
      );

      setCourse(response.data?.course || null);
      setStudents(response.data?.students || []);
      setPagination(response.pagination || {
        page: 1, limit: 10, total: 0, totalPages: 0
      });
    } catch (err) {
      setStudents([]);
      setError(
        getErrorMessage(err, "Không thể tải danh sách học viên.")
      );
    } finally {
      setLoading(false);
    }
  }, [courseId, page, status]);

  useEffect(() => {
    loadStudents();
  }, [loadStudents, reloadKey]);

  return (
    <div className="cgn-students-page">
      <nav className="cgn-students-breadcrumb">
        <Link to="/my-courses">
          <ArrowLeft size={17} />
          Khóa học của tôi
        </Link>
        <span>/</span>
        <strong>Danh sách học viên</strong>
      </nav>

      <header className="cgn-students-header">
        <div>
          <span className="cgn-students-eyebrow">
            <Users size={15} /> QUẢN LÝ HỌC VIÊN
          </span>
          <h1>Danh sách học viên</h1>
          <p>
            {course
              ? `Theo dõi học viên đăng ký khóa học "${course.title}".`
              : "Xem thông tin đăng ký và tiến độ học tập."}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setReloadKey((value) => value + 1)}
          disabled={loading}
          className="cgn-students-refresh"
        >
          <RefreshCw size={17} />
          Làm mới
        </button>
      </header>

      <Alert>{error}</Alert>

      {course && (
        <section className="cgn-students-course-banner">
          <div className="cgn-students-course-image">
            {course.coverImageUrl ? (
              <img src={course.coverImageUrl} alt={course.title} />
            ) : (
              <BookOpen size={27} />
            )}
          </div>

          <div>
            <small>KHÓA HỌC</small>
            <h2>{course.title}</h2>
          </div>

          <Link to={`/courses/${courseId}`}>
            Xem khóa học
          </Link>
        </section>
      )}

      <section className="cgn-students-panel">
        <div className="cgn-students-toolbar">
          <div>
            <h2>Học viên đăng ký</h2>
            <p>
              {loading
                ? "Đang cập nhật..."
                : `${pagination.total} học viên thuộc trạng thái đã chọn`}
            </p>
          </div>

          <label>
            Trạng thái
            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="active">Đang học</option>
              <option value="refunded">Đã hoàn tiền</option>
              <option value="revoked">Đã thu hồi quyền học</option>
            </select>
          </label>
        </div>

        {loading ? (
          <div className="cgn-students-loading">
            Đang tải danh sách học viên...
          </div>
        ) : students.length > 0 ? (
          <>
            <div className="cgn-students-table-wrap">
              <table className="cgn-students-table">
                <thead>
                  <tr>
                    <th>Học viên</th>
                    <th>Ngày đăng ký</th>
                    <th>Tiến độ học</th>
                    <th>Trạng thái</th>
                  </tr>
                </thead>

                <tbody>
                  {students.map((student) => (
                    <tr key={student.enrollmentId}>
                      <td>
                        <div className="cgn-students-person">
                          <div className="cgn-students-avatar">
                            {student.avatarUrl ? (
                              <img
                                src={student.avatarUrl}
                                alt=""
                              />
                            ) : (
                              <UserRound size={20} />
                            )}
                          </div>

                          <div>
                            <strong>{student.fullName}</strong>
                            <small>{student.email || "Không có email"}</small>
                          </div>
                        </div>
                      </td>

                      <td>
                        <div className="cgn-students-date">
                          <CalendarDays size={15} />
                          {formatDate(student.enrolledAt)}
                        </div>
                      </td>

                      <td>
                        <div className="cgn-students-progress">
                          <div className="cgn-students-progress-label">
                            <strong>{student.progressPercentage}%</strong>
                            <span>
                              {student.completedLessons}/{student.totalLessons} bài video
                            </span>
                          </div>

                          <div className="cgn-students-progress-track">
                            <div
                              style={{
                                width: `${Math.min(
                                  100,
                                  Math.max(0, student.progressPercentage)
                                )}%`,
                              }}
                            />
                          </div>
                        </div>
                      </td>

                      <td>
                        <span className={`cgn-students-status ${student.status}`}>
                          {student.status === "active" &&
                            <CheckCircle2 size={14} />}
                          {STATUS[student.status] || student.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Pagination
              pagination={pagination}
              onChange={setPage}
            />
          </>
        ) : !error ? (
          <div className="cgn-students-empty">
            <Users size={35} />
            <h3>Chưa có học viên</h3>
            <p>
              Không có học viên nào thuộc trạng thái đăng ký này.
            </p>
          </div>
        ) : null}
      </section>
    </div>
  );
}
