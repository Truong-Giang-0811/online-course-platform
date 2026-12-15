
import {
  useEffect,
  useMemo,
  useRef,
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
  ChevronDown,
  ChevronRight,
  Clock3,
  FileText,
  GraduationCap,
  MessageCircle,
  Play,
  Send,
  Trash2,
  UserRound,
} from "lucide-react";

import { getErrorMessage } from "../api/client";

import {
  courseApi,
  enrollmentApi,
  lessonApi,
  lessonCommentApi,
  sectionApi,
} from "../api/services";

import { useAuth } from "../context/auth-context";

import { formatDuration } from "../utils/constants";
import { getYouTubeEmbedUrl } from "../utils/youtube";

import Alert from "../components/Alert";
import LessonVideoChat from "../components/LessonVideoChat";

import "./LearnCoursePage.css";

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

const formatDate = (value) => {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return date.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
};

const safeDuration = (seconds) => {
  const value = Number(seconds);

  return formatDuration(
    Number.isFinite(value) && value >= 0
      ? Math.floor(value)
      : 0
  );
};

const isDirectVideo = (lesson) => {
  const url = lesson?.videoUrl || "";

  return (
    lesson?.videoProvider === "cloudinary" ||
    /\.(mp4|webm|ogg|m4v)(?:$|\?)/i.test(url)
  );
};

// ============================================================
// VIDEO PLAYER
// ============================================================

function VideoPlayer({ lesson, videoRef }) {
  const videoUrl = lesson?.videoUrl?.trim() || "";

  const youtubeEmbedUrl = videoUrl
    ? getYouTubeEmbedUrl(videoUrl)
    : null;

  if (!videoUrl) {
    return (
      <div className="watch-player">
        <div className="watch-player-empty">
          <Play size={38} />

          <strong>Bài học chưa có video</strong>

          <p>
            Bạn vẫn có thể xem nội dung và
            tài liệu của bài học bên dưới.
          </p>
        </div>
      </div>
    );
  }

  if (youtubeEmbedUrl) {
    return (
      <div className="watch-player">
        <iframe
          key={lesson._id}
          src={youtubeEmbedUrl}
          title={lesson.title}
          allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      </div>
    );
  }

  if (isDirectVideo(lesson)) {
    return (
      <div className="watch-player">
        <video
          key={lesson._id}
          ref={videoRef}
          src={videoUrl}
          controls
          playsInline
          preload="metadata"
          controlsList="nodownload"
        >
          Trình duyệt không hỗ trợ video này.
        </video>
      </div>
    );
  }

  return (
    <div className="watch-player">
      <div className="watch-player-empty">
        <Play size={38} />

        <strong>Không thể phát video</strong>

        <p>
          Nguồn video hiện tại không hỗ trợ
          phát trực tiếp. Giảng viên cần cập nhật
          đường dẫn video phù hợp.
        </p>
      </div>
    </div>
  );
}

// ============================================================
// COMMENT COMPONENT
// ============================================================

function LessonComments({
  courseId,
  sectionId,
  lessonId,
  user,
  instructorId,
}) {
  const textareaRef = useRef(null);

  const [comments, setComments] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);

  const [content, setContent] = useState("");
  const [replyTo, setReplyTo] = useState(null);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const refreshComments = () => {
    setReloadKey((previous) => previous + 1);
  };

  // ==========================================================
  // LOAD COMMENTS
  // ==========================================================

  useEffect(() => {
    let cancelled = false;

    const loadComments = async () => {
      try {
        const response = await lessonCommentApi.list(
          courseId,
          sectionId,
          lessonId,
          page
        );

        if (cancelled) return;

        const result = response?.data || {};

        setComments(
          Array.isArray(result.comments)
            ? result.comments
            : []
        );

        setTotal(
          Number(result.total) || 0
        );

        setHasMore(
          Boolean(result.hasMore)
        );

        setError("");
      } catch (err) {
        if (cancelled) return;

        setComments([]);

        setError(
          getErrorMessage(
            err,
            "Không thể tải bình luận."
          )
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadComments();

    return () => {
      cancelled = true;
    };
  }, [
    courseId,
    sectionId,
    lessonId,
    page,
    reloadKey,
  ]);

  // ==========================================================
  // SUBMIT COMMENT
  // ==========================================================

  const handleSubmit = async (event) => {
    event.preventDefault();

    const text = content.trim();

    if (!text || submitting) return;

    if (text.length > 5000) {
      setError(
        "Bình luận không được vượt quá 5000 ký tự."
      );
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      const payload = {
        content: text,
      };

      if (replyTo) {
        payload.parentId = getId(replyTo);
      }

      await lessonCommentApi.create(
        courseId,
        sectionId,
        lessonId,
        payload
      );

      setContent("");
      setReplyTo(null);

      if (page !== 1) {
        setPage(1);
      } else {
        refreshComments();
      }
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          "Không thể đăng bình luận."
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  // ==========================================================
  // REPLY
  // ==========================================================

  const handleReply = (comment) => {
    setReplyTo(comment);

    textareaRef.current?.focus();

    textareaRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  };

  const cancelReply = () => {
    setReplyTo(null);
  };

  // ==========================================================
  // DELETE
  // ==========================================================

  const handleDelete = async (comment) => {
    const commentId = getId(comment);

    if (!commentId || deletingId) return;

    const confirmed = window.confirm(
      "Bạn có chắc muốn xóa bình luận này?"
    );

    if (!confirmed) return;

    setDeletingId(commentId);
    setError("");

    try {
      await lessonCommentApi.remove(
        courseId,
        sectionId,
        lessonId,
        commentId
      );

      if (comments.length === 1 && page > 1) {
        setPage((previous) => previous - 1);
      } else {
        refreshComments();
      }
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          "Không thể xóa bình luận."
        )
      );
    } finally {
      setDeletingId(null);
    }
  };

  // ==========================================================
  // RENDER COMMENTS
  // ==========================================================

  const currentUserId = getId(user);

  const canModerate =
    user?.role === "admin" ||
    (
      user?.role === "instructor" &&
      currentUserId === instructorId
    );

  return (
    <section className="watch-comments">
      <div className="watch-heading">
        <MessageCircle size={21} />

        <h3>Bình luận</h3>

        <span>{total}</span>
      </div>

      <Alert>{error}</Alert>

      {/* COMMENT FORM */}

      <form
        className="watch-comment-form"
        onSubmit={handleSubmit}
      >
        <div className="watch-avatar">
          {user?.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt=""
            />
          ) : (
            user?.fullName
              ?.trim()
              .charAt(0)
              .toUpperCase() || "U"
          )}
        </div>

        <div className="watch-comment-editor">
          {replyTo && (
            <div className="watch-reply-label">
              <span>
                Đang trả lời{" "}
                <strong>
                  {replyTo.author?.fullName ||
                    "người dùng"}
                </strong>
              </span>

              <button
                type="button"
                onClick={cancelReply}
              >
                Hủy trả lời
              </button>
            </div>
          )}

          <textarea
            ref={textareaRef}
            value={content}
            onChange={(event) =>
              setContent(event.target.value)
            }
            placeholder="Viết bình luận của bạn..."
            aria-label="Nội dung bình luận"
            maxLength={5000}
            rows={3}
            disabled={submitting}
          />

          <div className="watch-comment-submit-row">
            <span>
              {content.length}/5000
            </span>

            <button
              type="submit"
              disabled={
                submitting ||
                !content.trim()
              }
            >
              <Send size={16} />

              {submitting
                ? "Đang gửi..."
                : replyTo
                  ? "Gửi trả lời"
                  : "Bình luận"}
            </button>
          </div>
        </div>
      </form>

      {/* COMMENT LIST */}

      {loading ? (
        <p className="watch-muted">
          Đang tải bình luận...
        </p>
      ) : comments.length === 0 ? (
        <div className="watch-comments-empty">
          Chưa có bình luận nào.
          Hãy bắt đầu cuộc thảo luận.
        </div>
      ) : (
        <div className="watch-comment-list">
          {comments.map((comment) => {
            const author = comment.author || {};

            const authorName =
              author.fullName || "Người dùng";

            const isAuthor =
              getId(comment.author) ===
              currentUserId;

            const canDelete =
              isAuthor || canModerate;

            const isCourseInstructor =
              getId(comment.author) ===
              instructorId;

            return (
              <article
                className="watch-comment"
                key={getId(comment)}
              >
                {/* AVATAR */}

                <div className="watch-avatar">
                  {author.avatarUrl ? (
                    <img
                      src={author.avatarUrl}
                      alt=""
                    />
                  ) : (
                    authorName
                      .charAt(0)
                      .toUpperCase()
                  )}
                </div>

                {/* CONTENT */}

                <div className="watch-comment-body">
                  <div className="watch-comment-meta">
                    <strong>
                      {authorName}
                    </strong>

                    {isCourseInstructor && (
                      <span className="watch-author-role">
                        Giảng viên
                      </span>
                    )}

                    <time>
                      {formatDate(comment.createdAt)}
                    </time>
                  </div>

                  {comment.parent && (
                    <small className="watch-parent-note">
                      Phản hồi bình luận
                    </small>
                  )}

                  <p>{comment.content}</p>

                  <div className="watch-comment-actions">
                    <button
                      type="button"
                      onClick={() =>
                        handleReply(comment)
                      }
                    >
                      Trả lời
                    </button>

                    {canDelete && (
                      <button
                        type="button"
                        disabled={
                          deletingId === getId(comment)
                        }
                        onClick={() =>
                          handleDelete(comment)
                        }
                      >
                        <Trash2 size={14} />

                        {deletingId === getId(comment)
                          ? "Đang xóa..."
                          : "Xóa"}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* PAGINATION */}

      {total > 20 && (
        <div className="watch-comment-pagination">
          <button
            type="button"
            disabled={
              loading || page <= 1
            }
            onClick={() =>
              setPage((previous) =>
                Math.max(1, previous - 1)
              )
            }
          >
            Trang trước
          </button>

          <span>
            Trang {page}
          </span>

          <button
            type="button"
            disabled={
              loading || !hasMore
            }
            onClick={() =>
              setPage((previous) =>
                previous + 1
              )
            }
          >
            Trang sau
          </button>
        </div>
      )}
    </section>
  );
}

// ============================================================
// MAIN PAGE
// ============================================================

export default function LearnCoursePage() {
  const {
    courseId,
    sectionId,
    lessonId,
  } = useParams();

  const navigate = useNavigate();
  const { user } = useAuth();
  const videoRef = useRef(null);

  const role = user?.role || "student";

  // ==========================================================
  // STATES
  // ==========================================================

  const [course, setCourse] = useState(null);

  const [sections, setSections] = useState([]);

  const [
    lessonsBySection,
    setLessonsBySection,
  ] = useState({});

  const [
    selectedLesson,
    setSelectedLesson,
  ] = useState(null);

  const [loading, setLoading] = useState(true);

  const [
    lessonLoading,
    setLessonLoading,
  ] = useState(false);

  const [error, setError] = useState("");

  const [openSections, setOpenSections] =
    useState({});

  // ==========================================================
  // ROUTES
  // ==========================================================

  const backPath =
    role === "instructor"
      ? "/my-courses"
      : role === "admin"
        ? "/manage-courses"
        : "/my-learning";

  // ==========================================================
  // LOAD COURSE AND CURRICULUM
  // ==========================================================

  useEffect(() => {
    let cancelled = false;

    const loadCourse = async () => {
      try {
        // Student bắt buộc phải đăng ký khóa học.
        if (role === "student") {
          const accessResponse =
            await enrollmentApi.check(courseId);

          if (cancelled) return;

          if (!accessResponse?.data?.canAccess) {
            navigate(`/courses/${courseId}`, {
              replace: true,
              state: {
                accessDenied: true,
              },
            });

            return;
          }
        }

        const [
          courseResponse,
          sectionResponse,
        ] = await Promise.all([
          courseApi.get(courseId),
          sectionApi.list(courseId),
        ]);

        if (cancelled) return;

        const courseSections =
          getRows(sectionResponse);

        const lessonEntries =
          await Promise.all(
            courseSections.map(
              async (section) => {
                const response =
                  await lessonApi.list(
                    courseId,
                    getId(section)
                  );

                return [
                  getId(section),
                  getRows(response),
                ];
              }
            )
          );

        if (cancelled) return;

        setCourse(courseResponse?.data || null);

        setSections(courseSections);

        setLessonsBySection(
          Object.fromEntries(lessonEntries)
        );

        setError("");
      } catch (err) {
        if (cancelled) return;

        setError(
          getErrorMessage(
            err,
            "Không thể tải nội dung khóa học."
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
  }, [
    courseId,
    navigate,
    role,
  ]);

  // ==========================================================
  // FLATTEN LESSON LIST
  // ==========================================================

  const allLessons = useMemo(() => {
    return sections.flatMap((section) => {
      const currentSectionId = getId(section);

      const sectionLessons =
        lessonsBySection[currentSectionId] || [];

      return sectionLessons.map((lesson) => ({
        ...lesson,
        sectionId: currentSectionId,
      }));
    });
  }, [
    sections,
    lessonsBySection,
  ]);

  // ==========================================================
  // SELECT LESSON
  // ==========================================================

  const selectedEntry = useMemo(() => {
    // Nếu URL có lessonId: chọn đúng bài học.
    if (sectionId && lessonId) {
      return (
        allLessons.find(
          (lesson) =>
            getId(lesson) === lessonId &&
            lesson.sectionId === sectionId
        ) || null
      );
    }

    // URL /learn/:courseId:
    // mặc định chọn bài học đầu tiên.
    return allLessons[0] || null;
  }, [
    allLessons,
    sectionId,
    lessonId,
  ]);

  // Đưa các ID về biến nguyên thủy để
  // dependency của useEffect ổn định.

  const targetSectionId =
    selectedEntry?.sectionId || "";

  const targetLessonId =
    getId(selectedEntry);

  // ==========================================================
  // LOAD SELECTED LESSON DETAIL
  // ==========================================================

  useEffect(() => {
    if (
      loading ||
      !targetSectionId ||
      !targetLessonId
    ) {
      return;
    }

    let cancelled = false;

    const loadLesson = async () => {
      try {
        const response =
          await lessonApi.get(
            courseId,
            targetSectionId,
            targetLessonId
          );

        if (cancelled) return;

        setSelectedLesson(
          response?.data || null
        );

        setError("");
      } catch (err) {
        if (cancelled) return;

        setSelectedLesson(null);

        setError(
          getErrorMessage(
            err,
            "Không thể mở bài học."
          )
        );
      } finally {
        if (!cancelled) {
          setLessonLoading(false);
        }
      }
    };

    loadLesson();

    return () => {
      cancelled = true;
    };
  }, [
    courseId,
    loading,
    targetSectionId,
    targetLessonId,
  ]);

  // ==========================================================
  // OPEN LESSON
  // ==========================================================

  const openLesson = (section, lesson) => {
    const nextSectionId = getId(section);
    const nextLessonId = getId(lesson);

    if (!nextSectionId || !nextLessonId) {
      return;
    }

    if (
      nextSectionId === targetSectionId &&
      nextLessonId === targetLessonId
    ) {
      return;
    }

    setLessonLoading(true);
    setError("");

    navigate(
      `/watch/${courseId}/${nextSectionId}/${nextLessonId}`
    );

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  // ==========================================================
  // EXPAND / COLLAPSE SECTION
  // ==========================================================

  const toggleSection = (id) => {
    setOpenSections((previous) => ({
      ...previous,
      [id]: previous[id] === false,
    }));
  };

  // ==========================================================
  // NEXT / PREVIOUS LESSON
  // ==========================================================

  const currentLessonIndex =
    allLessons.findIndex(
      (lesson) =>
        getId(lesson) === targetLessonId &&
        lesson.sectionId === targetSectionId
    );

  const previousLesson =
    currentLessonIndex > 0
      ? allLessons[currentLessonIndex - 1]
      : null;

  const nextLesson =
    currentLessonIndex >= 0 &&
    currentLessonIndex < allLessons.length - 1
      ? allLessons[currentLessonIndex + 1]
      : null;

  const openLessonEntry = (entry) => {
    if (!entry) return;

    openLesson(
      { _id: entry.sectionId },
      entry
    );
  };

  // ==========================================================
  // LOADING
  // ==========================================================

  if (loading) {
    return (
      <div className="watch-loading">
        Đang tải nội dung học tập...
      </div>
    );
  }

  // ==========================================================
  // COURSE ERROR
  // ==========================================================

  if (!course) {
    return (
      <div className="watch-page">
        <Alert>
          {error ||
            "Không thể mở khóa học."}
        </Alert>

        <Link to={backPath}>
          <ArrowLeft size={16} />
          Quay lại danh sách khóa học
        </Link>
      </div>
    );
  }

  // ==========================================================
  // INSTRUCTOR INFO
  // ==========================================================

  const instructorName =
    course.instructor?.fullName ||
    "Giảng viên CGNdemy";

  const instructorAvatar =
    course.instructor?.avatarUrl || "";

  const instructorId =
    getId(course.instructor);

  const currentLessonIsReady =
    selectedLesson &&
    getId(selectedLesson) === targetLessonId;

  const canUseVideoChat = user?.role === "student" && Number(course.price) > 0;

  const seekVideo = (seconds) => {
    const video = videoRef.current;
    if (!video || !Number.isFinite(seconds) || seconds < 0) return;

    video.currentTime = Number.isFinite(video.duration) ? Math.min(seconds, video.duration) : seconds;
    video.scrollIntoView({ block: "center" });
  };

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <div className="watch-page">
      {/* BREADCRUMB */}

      <nav className="watch-breadcrumb">
        <Link to={backPath}>
          <ArrowLeft size={16} />

          {role === "student"
            ? "Khóa học của tôi"
            : role === "instructor"
              ? "Khóa học của tôi"
              : "Quản lý khóa học"}
        </Link>

        <ChevronRight size={15} />

        <Link to={`/courses/${courseId}`}>
          {course.title}
        </Link>
      </nav>

      <Alert>{error}</Alert>

      {/* MAIN LAYOUT */}

      <div className="watch-layout">
        <main className="watch-main">
          {/* VIDEO AND LESSON DETAILS */}

          {lessonLoading ||
          (targetLessonId && !currentLessonIsReady) ? (
            <div className="watch-player watch-player-loading">
              Đang mở bài học...
            </div>
          ) : currentLessonIsReady ? (
            <>
              {/* VIDEO PLAYER */}

              <VideoPlayer
                lesson={selectedLesson}
                videoRef={videoRef}
              />

              {/* TITLE & META */}

              <div className="watch-video-info">
                <h1>
                  {selectedLesson.title}
                </h1>

                <div className="watch-video-meta">
                  <span>
                    <Clock3 size={16} />

                    {safeDuration(
                      selectedLesson.durationSeconds
                    )}
                  </span>

                  <span>
                    <BookOpen size={16} />
                    {course.title}
                  </span>
                </div>

                {/* INSTRUCTOR */}

                <div className="watch-instructor">
                  <div className="watch-avatar">
                    {instructorAvatar ? (
                      <img
                        src={instructorAvatar}
                        alt=""
                      />
                    ) : (
                      <UserRound size={22} />
                    )}
                  </div>

                  <div>
                    <strong>
                      {instructorName}
                    </strong>

                    <span>Giảng viên</span>
                  </div>
                </div>
              </div>

              {canUseVideoChat && selectedLesson.videoProvider === "cloudinary" && selectedLesson.videoUrl && (
                <LessonVideoChat
                  key={`${targetLessonId}:${selectedLesson.videoUrl}`}
                  courseId={courseId}
                  sectionId={targetSectionId}
                  lessonId={targetLessonId}
                  onSeek={seekVideo}
                />
              )}

              {/* DESCRIPTION */}

              <section className="watch-description">
                <h2>Nội dung bài học</h2>

                {selectedLesson.content ? (
                  <div className="watch-description-text">
                    {selectedLesson.content}
                  </div>
                ) : (
                  <p className="watch-muted">
                    Giảng viên chưa bổ sung
                    nội dung cho bài học.
                  </p>
                )}

                {/* DOCUMENTS */}

                {Array.isArray(
                  selectedLesson.resources
                ) &&
                  selectedLesson.resources.length > 0 && (
                    <div className="watch-resources">
                      <h3>
                        Tài liệu bài học
                      </h3>

                      {selectedLesson.resources.map(
                        (resource, index) => (
                          <a
                            key={
                              resource._id ||
                              resource.url ||
                              index
                            }
                            href={resource.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="watch-resource"
                          >
                            <FileText size={19} />

                            <span>
                              {resource.name ||
                                "Tài liệu"}
                            </span>

                            <ArrowRight size={15} />
                          </a>
                        )
                      )}
                    </div>
                  )}
              </section>

              {/* PREVIOUS / NEXT LESSON */}

              <div className="watch-lesson-navigation">
                <button
                  type="button"
                  disabled={!previousLesson}
                  onClick={() =>
                    openLessonEntry(previousLesson)
                  }
                >
                  <ArrowLeft size={16} />
                  Bài trước
                </button>

                <button
                  type="button"
                  disabled={!nextLesson}
                  onClick={() =>
                    openLessonEntry(nextLesson)
                  }
                >
                  Bài tiếp theo
                  <ArrowRight size={16} />
                </button>
              </div>

              {/* COMMENTS */}

              <LessonComments
                key={targetLessonId}
                courseId={courseId}
                sectionId={targetSectionId}
                lessonId={targetLessonId}
                user={user}
                instructorId={instructorId}
              />
            </>
          ) : (
            <div className="watch-no-lesson">
              <GraduationCap size={34} />

              <h2>
                {allLessons.length > 0
                  ? "Chọn một bài học để bắt đầu"
                  : "Khóa học chưa có bài học"}
              </h2>
            </div>
          )}
        </main>

        {/* CURRICULUM SIDEBAR */}

        <aside className="watch-sidebar">
          <div className="watch-sidebar-header">
            <h2>
              Nội dung khóa học
            </h2>

            <p>
              {sections.length} chương ·{" "}
              {allLessons.length} bài học
            </p>
          </div>

          <div className="watch-sidebar-list">
            {sections.map((section, index) => {
              const currentSectionId =
                getId(section);

              const sectionLessons =
                lessonsBySection[
                  currentSectionId
                ] || [];

              const isOpen =
                openSections[
                  currentSectionId
                ] !== false;

              return (
                <section
                  className="watch-section"
                  key={currentSectionId}
                >
                  {/* SECTION HEADER */}

                  <button
                    type="button"
                    className="watch-section-heading"
                    onClick={() =>
                      toggleSection(
                        currentSectionId
                      )
                    }
                    aria-expanded={isOpen}
                  >
                    <span>
                      <strong>
                        Chương {index + 1}:{" "}
                        {section.title}
                      </strong>

                      <small>
                        {sectionLessons.length} bài học
                      </small>
                    </span>

                    {isOpen ? (
                      <ChevronDown size={18} />
                    ) : (
                      <ChevronRight size={18} />
                    )}
                  </button>

                  {/* LESSON LIST */}

                  {isOpen && (
                    <div className="watch-section-lessons">
                      {sectionLessons.map(
                        (
                          lesson,
                          lessonIndex
                        ) => {
                          const currentLessonId =
                            getId(lesson);

                          const active =
                            targetSectionId ===
                              currentSectionId &&
                            targetLessonId ===
                              currentLessonId;

                          return (
                            <button
                              key={
                                currentLessonId
                              }
                              type="button"
                              className={
                                `watch-lesson ${
                                  active
                                    ? "active"
                                    : ""
                                }`
                              }
                              onClick={() =>
                                openLesson(
                                  section,
                                  lesson
                                )
                              }
                            >
                              <span className="watch-lesson-icon">
                                <Play size={14} />
                              </span>

                              <span className="watch-lesson-copy">
                                <strong>
                                  {lessonIndex + 1}.{" "}
                                  {lesson.title}
                                </strong>

                                <small>
                                  {safeDuration(
                                    lesson.durationSeconds
                                  )}
                                </small>
                              </span>
                            </button>
                          );
                        }
                      )}

                      {sectionLessons.length === 0 && (
                        <p className="watch-muted">
                          Chương này chưa có bài học.
                        </p>
                      )}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
}
