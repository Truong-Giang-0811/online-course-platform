
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AlertCircle, ArrowLeft, ArrowRight, BookOpen, CheckCircle2, ChevronDown,
  ChevronRight, Clock3, FileText, GraduationCap, LockKeyhole,
  MessageCircle, Play, Send, Trash2, UserRound
} from "lucide-react";

import { getErrorMessage } from "../api/client";
import {
  courseApi, enrollmentApi, lessonApi, lessonCommentApi,
  learningProgressApi, sectionApi
} from "../api/services";
import { useAuth } from "../context/auth-context";
import { formatDuration } from "../utils/constants";
import { getYouTubeEmbedUrl } from "../utils/youtube";
import Alert from "../components/Alert";
import LessonVideoChat from "../components/LessonVideoChat";
import TrackedVideoPlayer from "../components/TrackedVideoPlayer";

import "./LearnCoursePage.css";

// ============================================================
// HELPERS
// ============================================================

const getId = (value) => {
  if (!value) return "";
  return typeof value === "string" ? value : String(value._id || value.id || "");
};

const getRows = (response) => {
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.data?.items)) return response.data.items;
  return [];
};

const formatDate = (value) => {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("vi-VN");
};

const safeDuration = (seconds) => {
  const value = Number(seconds);
  return formatDuration(Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0);
};

const isDirectVideo = (lesson) => {
  const url = lesson?.videoUrl || "";
  return lesson?.videoProvider === "cloudinary" ||
    /\.(mp4|webm|ogg|m4v)(?:$|\?)/i.test(url);
};

// ============================================================
// VIDEO PLAYER CHO ADMIN / INSTRUCTOR
// ============================================================

function VideoPlayer({ lesson }) {
  const videoUrl = lesson?.videoUrl?.trim() || "";
  const youtubeUrl = videoUrl ? getYouTubeEmbedUrl(videoUrl) : null;

  if (!videoUrl) {
    return (
      <div className="watch-player">
        <div className="watch-player-empty">
          <Play size={38} />
          <strong>Bài học chưa có video</strong>
          <p>Giảng viên chưa bổ sung video cho bài học này.</p>
        </div>
      </div>
    );
  }

  if (youtubeUrl) {
    return (
      <div className="watch-player">
        <iframe
          key={getId(lesson)}
          src={youtubeUrl}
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
          key={getId(lesson)}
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
        <AlertCircle size={38} />
        <strong>Không thể phát video</strong>
        <p>Nguồn video hiện tại không được hỗ trợ. Giảng viên cần cập nhật lại video.</p>
      </div>
    </div>
  );
}

// ============================================================
// COMMENTS - GIỮ NGUYÊN NGHIỆP VỤ
// ============================================================

function LessonComments({ courseId, sectionId, lessonId, user, instructorId }) {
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

  const refreshComments = () => setReloadKey((value) => value + 1);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    async function loadComments() {
      try {
        const response = await lessonCommentApi.list(courseId, sectionId, lessonId, page);
        if (cancelled) return;

        const result = response?.data || {};
        setComments(Array.isArray(result.comments) ? result.comments : []);
        setTotal(Number(result.total) || 0);
        setHasMore(Boolean(result.hasMore));
        setError("");
      } catch (err) {
        if (cancelled) return;
        setComments([]);
        setError(getErrorMessage(err, "Không thể tải bình luận."));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadComments();
    return () => { cancelled = true; };
  }, [courseId, sectionId, lessonId, page, reloadKey]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const text = content.trim();
    if (!text || submitting) return;

    if (text.length > 5000) {
      setError("Bình luận không được vượt quá 5000 ký tự.");
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      const payload = { content: text };
      if (replyTo) payload.parentId = getId(replyTo);

      await lessonCommentApi.create(courseId, sectionId, lessonId, payload);
      setContent("");
      setReplyTo(null);

      if (page !== 1) setPage(1);
      else refreshComments();
    } catch (err) {
      setError(getErrorMessage(err, "Không thể đăng bình luận."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReply = (comment) => {
    setReplyTo(comment);
    textareaRef.current?.focus();
    textareaRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const handleDelete = async (comment) => {
    const commentId = getId(comment);
    if (!commentId || deletingId) return;
    if (!window.confirm("Bạn có chắc muốn xóa bình luận này?")) return;

    setDeletingId(commentId);
    setError("");

    try {
      await lessonCommentApi.remove(courseId, sectionId, lessonId, commentId);
      if (comments.length === 1 && page > 1) setPage((value) => value - 1);
      else refreshComments();
    } catch (err) {
      setError(getErrorMessage(err, "Không thể xóa bình luận."));
    } finally {
      setDeletingId(null);
    }
  };

  const currentUserId = getId(user);
  const canModerate = user?.role === "admin" ||
    (user?.role === "instructor" && currentUserId === instructorId);

  return (
    <section className="watch-comments">
      <div className="watch-heading">
        <MessageCircle size={21} />
        <h3>Bình luận</h3>
        <span>{total}</span>
      </div>

      <Alert>{error}</Alert>

      <form className="watch-comment-form" onSubmit={handleSubmit}>
        <div className="watch-avatar">
          {user?.avatarUrl
            ? <img src={user.avatarUrl} alt="" />
            : user?.fullName?.trim().charAt(0).toUpperCase() || "U"}
        </div>

        <div className="watch-comment-editor">
          {replyTo && (
            <div className="watch-reply-label">
              <span>
                Đang trả lời <strong>{replyTo.author?.fullName || "người dùng"}</strong>
              </span>
              <button type="button" onClick={() => setReplyTo(null)}>Hủy trả lời</button>
            </div>
          )}

          <textarea
            ref={textareaRef}
            value={content}
            onChange={(event) => setContent(event.target.value)}
            placeholder="Viết bình luận của bạn..."
            aria-label="Nội dung bình luận"
            maxLength={5000}
            rows={3}
            disabled={submitting}
          />

          <div className="watch-comment-submit-row">
            <span>{content.length}/5000</span>
            <button type="submit" disabled={submitting || !content.trim()}>
              <Send size={16} />
              {submitting ? "Đang gửi..." : replyTo ? "Gửi trả lời" : "Bình luận"}
            </button>
          </div>
        </div>
      </form>

      {loading ? (
        <p className="watch-muted">Đang tải bình luận...</p>
      ) : comments.length === 0 ? (
        <div className="watch-comments-empty">
          Chưa có bình luận nào. Hãy bắt đầu cuộc thảo luận.
        </div>
      ) : (
        <div className="watch-comment-list">
          {comments.map((comment) => {
            const author = comment.author || {};
            const authorName = author.fullName || "Người dùng";
            const isAuthor = getId(comment.author) === currentUserId;
            const canDelete = isAuthor || canModerate;
            const isCourseInstructor = getId(comment.author) === instructorId;

            return (
              <article className="watch-comment" key={getId(comment)}>
                <div className="watch-avatar">
                  {author.avatarUrl
                    ? <img src={author.avatarUrl} alt="" />
                    : authorName.charAt(0).toUpperCase()}
                </div>

                <div className="watch-comment-body">
                  <div className="watch-comment-meta">
                    <strong>{authorName}</strong>
                    {isCourseInstructor && <span className="watch-author-role">Giảng viên</span>}
                    <time>{formatDate(comment.createdAt)}</time>
                  </div>

                  {comment.parent && (
                    <small className="watch-parent-note">Phản hồi bình luận</small>
                  )}

                  <p>{comment.content}</p>

                  <div className="watch-comment-actions">
                    <button type="button" onClick={() => handleReply(comment)}>Trả lời</button>

                    {canDelete && (
                      <button
                        type="button"
                        disabled={deletingId === getId(comment)}
                        onClick={() => handleDelete(comment)}
                      >
                        <Trash2 size={14} />
                        {deletingId === getId(comment) ? "Đang xóa..." : "Xóa"}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {total > 20 && (
        <div className="watch-comment-pagination">
          <button
            type="button"
            disabled={loading || page <= 1}
            onClick={() => setPage((value) => Math.max(1, value - 1))}
          >
            Trang trước
          </button>

          <span>Trang {page}</span>

          <button
            type="button"
            disabled={loading || !hasMore}
            onClick={() => setPage((value) => value + 1)}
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
  const { courseId, sectionId, lessonId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const videoPlayerRef = useRef(null);

  const role = user?.role || "student";
  const isStudent = role === "student";

  const [course, setCourse] = useState(null);
  const [sections, setSections] = useState([]);
  const [lessonsBySection, setLessonsBySection] = useState({});
  const [selectedLesson, setSelectedLesson] = useState(null);
  const [loading, setLoading] = useState(true);
  const [lessonLoading, setLessonLoading] = useState(false);
  const [error, setError] = useState("");
  const [lessonError, setLessonError] = useState("");
  const [openSections, setOpenSections] = useState({});

  const [progress, setProgress] = useState(null);
  const [progressLoading, setProgressLoading] = useState(isStudent);
  const [progressError, setProgressError] = useState("");
  const [blockedNotice, setBlockedNotice] = useState("");

  const backPath = role === "instructor" ? "/my-courses" :
    role === "admin" ? "/manage-courses" : "/my-learning";

  // ==========================================================
  // LOAD PROGRESS
  // ==========================================================

  const refreshProgress = useCallback(async () => {
    if (!isStudent) return null;
    const response = await learningProgressApi.get(courseId);
    setProgress(response.data);
    setProgressError("");
    return response.data;
  }, [courseId, isStudent]);

  useEffect(() => {
    if (!isStudent || !courseId) {
      setProgressLoading(false);
      return;
    }

    let cancelled = false;
    setProgressLoading(true);
    setProgress(null);

    learningProgressApi.get(courseId)
      .then((response) => {
        if (cancelled) return;
        setProgress(response.data);
        setProgressError("");
      })
      .catch((err) => {
        if (!cancelled) setProgressError(getErrorMessage(err, "Không thể tải tiến độ học tập."));
      })
      .finally(() => {
        if (!cancelled) setProgressLoading(false);
      });

    return () => { cancelled = true; };
  }, [courseId, isStudent]);

  // ==========================================================
  // LOAD COURSE AND CURRICULUM
  // ==========================================================

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    setCourse(null);
    setSections([]);
    setLessonsBySection({});

    async function loadCourse() {
      try {
        if (isStudent) {
          const accessResponse = await enrollmentApi.check(courseId);
          if (cancelled) return;

          if (!accessResponse?.data?.canAccess) {
            navigate(`/courses/${courseId}`, {
              replace: true,
              state: { accessDenied: true }
            });
            return;
          }
        }

        const [courseResponse, sectionResponse] = await Promise.all([
          courseApi.get(courseId),
          sectionApi.list(courseId)
        ]);

        if (cancelled) return;

        const courseSections = getRows(sectionResponse);
        const lessonEntries = await Promise.all(
          courseSections.map(async (section) => {
            const response = await lessonApi.list(courseId, getId(section));
            return [getId(section), getRows(response)];
          })
        );

        if (cancelled) return;

        setCourse(courseResponse?.data || null);
        setSections(courseSections);
        setLessonsBySection(Object.fromEntries(lessonEntries));
      } catch (err) {
        if (!cancelled) setError(getErrorMessage(err, "Không thể tải nội dung khóa học."));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadCourse();
    return () => { cancelled = true; };
  }, [courseId, isStudent, navigate]);

  // ==========================================================
  // ORDERED LESSON LIST
  // ==========================================================

  const allLessons = useMemo(() => sections.flatMap((section) => {
    const currentSectionId = getId(section);
    const items = lessonsBySection[currentSectionId] || [];
    return items.map((lesson) => ({ ...lesson, sectionId: currentSectionId }));
  }), [sections, lessonsBySection]);

  const progressMap = useMemo(() => new Map(
    (progress?.lessons || []).map((item) => [String(item.lessonId), item])
  ), [progress?.lessons]);

  const getLessonProgress = (id) => progressMap.get(getId(id)) || null;

  const isLessonLocked = (id) => {
    if (!isStudent) return false;
    return Boolean(getLessonProgress(id)?.isLocked);
  };

  // ==========================================================
  // SELECT LESSON
  // ==========================================================

  const selectedEntry = useMemo(() => {
    if (sectionId && lessonId) {
      return allLessons.find((item) =>
        getId(item) === lessonId && item.sectionId === sectionId
      ) || null;
    }

    if (isStudent && progress?.continueLessonId) {
      return allLessons.find((item) =>
        getId(item) === String(progress.continueLessonId)
      ) || allLessons[0] || null;
    }

    return allLessons[0] || null;
  }, [allLessons, sectionId, lessonId, isStudent, progress?.continueLessonId]);

  const targetSectionId = selectedEntry?.sectionId || "";
  const targetLessonId = getId(selectedEntry);
  const targetProgress = getLessonProgress(targetLessonId);
  const targetLocked = isStudent && Boolean(targetProgress?.isLocked);
  const progressReady = !isStudent || (!progressLoading && Boolean(progress));

  // ==========================================================
  // FIX: /learn/:courseId PHẢI CHỐT URL BÀI HỌC CỤ THỂ
  // ==========================================================

  useEffect(() => {
    if (!isStudent || !progressReady || loading || sectionId || lessonId) return;

    const nextSectionId = progress?.continueSectionId || targetSectionId;
    const nextLessonId = progress?.continueLessonId || targetLessonId;

    if (!nextSectionId || !nextLessonId) return;

    navigate(`/watch/${courseId}/${nextSectionId}/${nextLessonId}`, {
      replace: true
    });
  }, [
    isStudent, progressReady, loading, courseId, sectionId, lessonId,
    progress?.continueSectionId, progress?.continueLessonId,
    targetSectionId, targetLessonId, navigate
  ]);

  // ==========================================================
  // LOAD LESSON DETAIL
  // ==========================================================

  useEffect(() => {
    if (loading || !progressReady || !targetSectionId || !targetLessonId) return;

    // Nếu đang ở /learn, đợi điều hướng sang URL bài cụ thể.
    if (isStudent && !sectionId && !lessonId) return;

    if (targetLocked) {
      setSelectedLesson(null);
      setLessonLoading(false);
      setLessonError("");
      return;
    }

    let cancelled = false;
    setLessonLoading(true);
    setSelectedLesson(null);
    setLessonError("");

    async function loadLesson() {
      try {
        const response = await lessonApi.get(courseId, targetSectionId, targetLessonId);
        if (!cancelled) setSelectedLesson(response?.data || null);
      } catch (err) {
        if (!cancelled) {
          setSelectedLesson(null);
          setLessonError(getErrorMessage(err, "Không thể mở bài học."));
        }
      } finally {
        if (!cancelled) setLessonLoading(false);
      }
    }

    loadLesson();
    return () => { cancelled = true; };
  }, [
    courseId, loading, progressReady, targetSectionId, targetLessonId,
    targetLocked, isStudent, sectionId, lessonId
  ]);

  // ==========================================================
  // CONTINUE LEARNING
  // ==========================================================

  const goToContinueLesson = () => {
    const nextId = progress?.continueLessonId;
    const nextSection = progress?.continueSectionId;

    setBlockedNotice("");

    if (isStudent && nextId && nextSection) {
      navigate(`/watch/${courseId}/${nextSection}/${nextId}`, { replace: true });
    } else {
      navigate(`/learn/${courseId}`, { replace: true });
    }
  };

  // ==========================================================
  // OPEN LESSON
  // ==========================================================

  const openLesson = (section, lesson) => {
    const nextSectionId = getId(section);
    const nextLessonId = getId(lesson);
    if (!nextSectionId || !nextLessonId) return;

    if (isStudent && isLessonLocked(nextLessonId)) {
      const current = progress?.lessons?.find((item) =>
        item.lessonId === progress?.continueLessonId
      );

      setBlockedNotice(
        `Bài "${lesson.title}" chưa được mở khóa. ` +
        `Bạn cần hoàn thành "${current?.title || "bài học trước đó"}" để tiếp tục.`
      );

      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    setBlockedNotice("");

    if (nextSectionId === targetSectionId && nextLessonId === targetLessonId) return;

    setLessonError("");
    navigate(`/watch/${courseId}/${nextSectionId}/${nextLessonId}`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openLessonEntry = (entry) => {
    if (entry) openLesson({ _id: entry.sectionId }, entry);
  };

  const toggleSection = (id) => {
    setOpenSections((previous) => ({
      ...previous,
      [id]: previous[id] === false
    }));
  };

  // ==========================================================
  // PREVIOUS / NEXT
  // ==========================================================

  const currentLessonIndex = allLessons.findIndex((item) =>
    getId(item) === targetLessonId && item.sectionId === targetSectionId
  );

  const previousLesson = currentLessonIndex > 0
    ? allLessons[currentLessonIndex - 1] : null;

  const nextLesson = currentLessonIndex >= 0 && currentLessonIndex < allLessons.length - 1
    ? allLessons[currentLessonIndex + 1] : null;

  const nextLocked = nextLesson ? isLessonLocked(getId(nextLesson)) : false;

  // ==========================================================
  // UPDATE POSITION IN SIDEBAR
  // ==========================================================

  const handleProgressSaved = useCallback((result, currentLessonId) => {
    const savedProgress = result?.progress;
    const seconds = Number(savedProgress?.lastPositionSeconds);

    if (!savedProgress || !Number.isFinite(seconds)) return;

    setProgress((previous) => {
      if (!previous) return previous;

      const oldLesson = previous.lessons?.find((item) =>
        item.lessonId === currentLessonId
      );

      if (!oldLesson || oldLesson.lastPositionSeconds === seconds) return previous;

      return {
        ...previous,
        lessons: previous.lessons.map((item) =>
          item.lessonId === currentLessonId
            ? { ...item, lastPositionSeconds: seconds }
            : item
        )
      };
    });
  }, []);

  const handleVideoCompleted = async () => {
    try {
      await refreshProgress();
    } catch (err) {
      setProgressError(getErrorMessage(err, "Không thể cập nhật tiến độ khóa học."));
    }
  };

  // ==========================================================
  // LOADING
  // ==========================================================

  if (loading) {
    return <div className="watch-loading">Đang tải nội dung học tập...</div>;
  }

  if (!course) {
    return (
      <div className="watch-page">
        <Alert>{error || "Không thể mở khóa học."}</Alert>
        <Link to={backPath}><ArrowLeft size={16} /> Quay lại danh sách khóa học</Link>
      </div>
    );
  }

  const instructorName = course.instructor?.fullName || "Giảng viên CGNdemy";
  const instructorAvatar = course.instructor?.avatarUrl || "";
  const instructorId = getId(course.instructor);
  const currentLessonIsReady = selectedLesson && getId(selectedLesson) === targetLessonId;
  const currentIsCompleted = Boolean(targetProgress?.completed);

  const canUseVideoChat = user?.role === "student" && Number(course.price) > 0;

  const seekVideo = (seconds) => {
    const video = videoPlayerRef.current?.querySelector("video");
    if (!video || !Number.isFinite(seconds) || seconds < 0) return;

    const seek = () => {
      video.currentTime = Number.isFinite(video.duration) ? Math.min(seconds, video.duration) : seconds;
    };
    if (video.readyState === 0) video.addEventListener("loadedmetadata", seek, { once: true });
    else seek();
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
          {role === "admin" ? "Quản lý khóa học" : "Khóa học của tôi"}
        </Link>
        <ChevronRight size={15} />
        <Link to={`/courses/${courseId}`}>{course.title}</Link>
      </nav>

      <Alert>{error}</Alert>

      {/* THÔNG BÁO BÀI BỊ KHÓA */}
      {blockedNotice && (
        <div className="watch-lock-notice" role="alert">
          <LockKeyhole size={21} />
          <div>
            <strong>Bài học chưa được mở khóa</strong>
            <p>{blockedNotice}</p>
            <button type="button" onClick={goToContinueLesson}>
              Quay lại bài đang học <ArrowRight size={15} />
            </button>
          </div>
          <button
            type="button"
            className="watch-lock-dismiss"
            onClick={() => setBlockedNotice("")}
            aria-label="Đóng thông báo"
          >
            ×
          </button>
        </div>
      )}

      {/* LỖI TẢI TIẾN ĐỘ */}
      {progressError && (
        <div className="watch-progress-error" role="alert">
          <AlertCircle size={17} />
          <span>{progressError}</span>
          <button
            type="button"
            onClick={() => refreshProgress().catch((err) =>
              setProgressError(getErrorMessage(err, "Không thể tải lại tiến độ."))
            )}
          >
            Thử lại
          </button>
        </div>
      )}

      {/* MAIN LAYOUT */}
      <div className="watch-layout">
        <main className="watch-main">
          {!progressReady && isStudent ? (
            <div className="watch-player watch-player-loading">
              {progressLoading
                ? "Đang tải tiến độ học tập..."
                : "Không thể tải tiến độ. Vui lòng thử lại."}
            </div>
          ) : isStudent && !sectionId && !lessonId && targetLessonId ? (
            <div className="watch-player watch-player-loading">
              Đang chuyển đến bài học của bạn...
            </div>
          ) : targetLocked ? (
            <div className="watch-locked-panel">
              <LockKeyhole size={48} />
              <h2>Bài học chưa được mở khóa</h2>
              <p>
                Bạn cần hoàn thành những bài học trước đó theo đúng lộ trình
                để có thể xem nội dung bài học này.
              </p>
              <button type="button" onClick={goToContinueLesson}>
                <ArrowLeft size={17} /> Quay lại bài đang học
              </button>
            </div>
          ) : lessonLoading ? (
            <div className="watch-player watch-player-loading">
              Đang mở bài học...
            </div>
          ) : lessonError ? (
            <div className="watch-locked-panel">
              <AlertCircle size={44} />
              <h2>Không thể mở bài học</h2>
              <p>{lessonError}</p>
              <button type="button" onClick={goToContinueLesson}>
                <ArrowLeft size={17} /> Quay lại bài đang học
              </button>
            </div>
          ) : currentLessonIsReady ? (
            <>
              {/* VIDEO PLAYER */}
              <div ref={videoPlayerRef}>
                {isStudent && isDirectVideo(selectedLesson) ? (
                  <TrackedVideoPlayer
                    key={targetLessonId}
                    courseId={courseId}
                    lesson={selectedLesson}
                    initialPosition={targetProgress?.lastPositionSeconds || 0}
                    completed={currentIsCompleted}
                    onSaved={(result) => handleProgressSaved(result, targetLessonId)}
                    onCompleted={handleVideoCompleted}
                  />
                ) : (
                  <VideoPlayer lesson={selectedLesson} />
                )}
              </div>

              {/* COURSE PROGRESS */}
              {isStudent && progress && (
                <div className="watch-learning-progress">
                  <div>
                    <span>Tiến độ khóa học</span>
                    <strong>{progress.percentage}%</strong>
                  </div>
                  <div className="watch-learning-progress-track">
                    <div style={{ width: `${progress.percentage}%` }} />
                  </div>
                  <small>
                    {progress.completedLessons}/{progress.totalLessons} bài học đã hoàn thành
                  </small>
                </div>
              )}

              {/* VIDEO INFORMATION */}
              <div className="watch-video-info">
                <h1>{selectedLesson.title}</h1>

                <div className="watch-video-meta">
                  <span>
                    <Clock3 size={16} />
                    {safeDuration(selectedLesson.durationSeconds)}
                  </span>

                  <span>
                    <BookOpen size={16} />
                    {course.title}
                  </span>

                  {isStudent && (
                    <span style={{ color: currentIsCompleted ? "#16835b" : "#147d69" }}>
                      {currentIsCompleted ? (
                        <><CheckCircle2 size={16} /> Đã hoàn thành</>
                      ) : (
                        <><Play size={16} /> Đang học</>
                      )}
                    </span>
                  )}
                </div>

                {/* INSTRUCTOR */}
                <div className="watch-instructor">
                  <div className="watch-avatar">
                    {instructorAvatar ? (
                      <img src={instructorAvatar} alt="" />
                    ) : (
                      <UserRound size={22} />
                    )}
                  </div>

                  <div>
                    <strong>{instructorName}</strong>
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

              {/* LESSON DESCRIPTION */}
              <section className="watch-description">
                <h2>Nội dung bài học</h2>

                {selectedLesson.content ? (
                  <div className="watch-description-text">{selectedLesson.content}</div>
                ) : (
                  <p className="watch-muted">
                    Giảng viên chưa bổ sung nội dung cho bài học.
                  </p>
                )}

                {/* RESOURCES */}
                {Array.isArray(selectedLesson.resources) && selectedLesson.resources.length > 0 && (
                  <div className="watch-resources">
                    <h3>Tài liệu bài học</h3>

                    {selectedLesson.resources.map((resource, index) => (
                      <a
                        key={resource._id || resource.url || index}
                        href={resource.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="watch-resource"
                      >
                        <FileText size={19} />
                        <span>{resource.name || "Tài liệu"}</span>
                        <ArrowRight size={15} />
                      </a>
                    ))}
                  </div>
                )}
              </section>

              {/* PREVIOUS / NEXT LESSON */}
              <div className="watch-lesson-navigation">
                <button
                  type="button"
                  disabled={!previousLesson}
                  onClick={() => openLessonEntry(previousLesson)}
                >
                  <ArrowLeft size={16} />
                  Bài trước
                </button>

                <button
                  type="button"
                  disabled={!nextLesson || nextLocked}
                  onClick={() => openLessonEntry(nextLesson)}
                  title={nextLocked ? "Hoàn thành bài hiện tại để mở khóa" : ""}
                >
                  {nextLocked && <LockKeyhole size={16} />}
                  Bài tiếp theo <ArrowRight size={16} />
                </button>
              </div>

              {nextLocked && isStudent && (
                <p className="watch-next-locked-hint">
                  <LockKeyhole size={15} />
                  Xem hết bài học hiện tại để mở khóa bài tiếp theo.
                </p>
              )}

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
            <h2>Nội dung khóa học</h2>
            <p>{sections.length} chương · {allLessons.length} bài học</p>

            {isStudent && progress && (
              <div className="watch-sidebar-progress">
                <div>
                  <span>
                    Đã hoàn thành {progress.completedLessons}/{progress.totalLessons} bài
                  </span>
                  <strong>{progress.percentage}%</strong>
                </div>

                <div className="watch-sidebar-progress-track">
                  <div style={{ width: `${progress.percentage}%` }} />
                </div>
              </div>
            )}
          </div>

          <div className="watch-sidebar-list">
            {sections.map((section, sectionIndex) => {
              const currentSectionId = getId(section);
              const sectionLessons = lessonsBySection[currentSectionId] || [];
              const isOpen = openSections[currentSectionId] !== false;

              return (
                <section className="watch-section" key={currentSectionId}>
                  <button
                    type="button"
                    className="watch-section-heading"
                    onClick={() => toggleSection(currentSectionId)}
                    aria-expanded={isOpen}
                  >
                    <span>
                      <strong>Chương {sectionIndex + 1}: {section.title}</strong>
                      <small>{sectionLessons.length} bài học</small>
                    </span>

                    {isOpen ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                  </button>

                  {isOpen && (
                    <div className="watch-section-lessons">
                      {sectionLessons.map((lesson, lessonIndex) => {
                        const currentLessonId = getId(lesson);
                        const state = getLessonProgress(currentLessonId);
                        const locked = isStudent && Boolean(state?.isLocked);
                        const completed = isStudent && Boolean(state?.completed);
                        const active = targetSectionId === currentSectionId &&
                          targetLessonId === currentLessonId;

                        return (
                          <button
                            key={currentLessonId}
                            type="button"
                            className={`watch-lesson ${active ? "active" : ""} ${locked ? "locked" : ""} ${completed ? "completed" : ""}`}
                            onClick={() => openLesson(section, lesson)}
                            aria-label={
                              locked
                                ? `${lesson.title} - Chưa mở khóa, cần hoàn thành bài trước`
                                : lesson.title
                            }
                          >
                            <span className="watch-lesson-icon">
                              {locked ? (
                                <LockKeyhole size={15} />
                              ) : completed ? (
                                <CheckCircle2 size={16} />
                              ) : (
                                <Play size={14} />
                              )}
                            </span>

                            <span className="watch-lesson-copy">
                              <strong>{lessonIndex + 1}. {lesson.title}</strong>
                              <small>{safeDuration(lesson.durationSeconds)}</small>

                              {locked && (
                                <small className="watch-lesson-lock-text">
                                  <LockKeyhole size={12} /> Chưa mở khóa
                                </small>
                              )}

                              {completed && (
                                <small className="watch-lesson-done-text">
                                  <CheckCircle2 size={12} /> Đã hoàn thành
                                </small>
                              )}

                              {!locked && !completed && isStudent &&
                                Number(state?.lastPositionSeconds) > 0 && (
                                  <small className="watch-lesson-resume-text">
                                    Đã xem đến {safeDuration(state.lastPositionSeconds)}
                                  </small>
                                )}
                            </span>
                          </button>
                        );
                      })}

                      {sectionLessons.length === 0 && (
                        <p className="watch-muted">Chương này chưa có bài học.</p>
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
