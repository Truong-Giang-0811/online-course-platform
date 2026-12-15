
import { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, RotateCcw } from "lucide-react";
import { learningProgressApi } from "../api/services";

const formatTime = (seconds) => {
  const n = Math.floor(Math.max(0, Number(seconds) || 0));
  return `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
};

export default function TrackedVideoPlayer({
  courseId, lesson, initialPosition = 0, completed = false, onSaved, onCompleted
}) {
  const videoRef = useRef(null);
  const previousTimeRef = useRef(null);
  const segmentRef = useRef(null);
  const lastSaveRef = useRef(0);
  const queueRef = useRef(Promise.resolve());
  const restoringRef = useRef(false);
  const readyRef = useRef(false);
  const completedRef = useRef(completed);
  const finishedRef = useRef(false);
  const mountedRef = useRef(true);
  const onSavedRef = useRef(onSaved);
  const onCompletedRef = useRef(onCompleted);

  const [resumedAt, setResumedAt] = useState(0);
  const [saveError, setSaveError] = useState("");
  const [isCompleted, setIsCompleted] = useState(completed);

  const lessonId = String(lesson?._id || "");

  useEffect(() => {
    onSavedRef.current = onSaved;
    onCompletedRef.current = onCompleted;
  }, [onSaved, onCompleted]);

  useEffect(() => {
    completedRef.current = completed;
    setIsCompleted(completed);
  }, [completed]);

  // Ghi nhận đoạn video thực sự đang phát.
  const recordPlayback = (video) => {
    if (
      !readyRef.current ||
      restoringRef.current ||
      completedRef.current ||
      video.seeking ||
      video.playbackRate <= 0
    ) return;

    const now = video.currentTime;
    const previous = previousTimeRef.current;

    if (previous !== null) {
      const delta = now - previous;

      if (delta > 0 && delta <= Math.max(1.5, video.playbackRate * 1.5)) {
        if (segmentRef.current && previous <= segmentRef.current.end + 0.3) {
          segmentRef.current.end = now;
        } else {
          segmentRef.current = { start: previous, end: now };
        }
      }
    }

    previousTimeRef.current = now;
  };

  // Mỗi lần gửi tối đa 10 giây đã phát, theo đúng quy tắc Backend.
  const enqueueProgress = (ended = false, overridePosition = null, videoOverride = null) => {
    const video = videoOverride || videoRef.current;

    if (!video || !lessonId || completedRef.current || !readyRef.current) {
      return Promise.resolve(null);
    }

    const duration = Number(video.duration);
    if (!Number.isFinite(duration) || duration <= 0) return Promise.resolve(null);

    const segment = segmentRef.current;
    segmentRef.current = null;

    const rawPosition = overridePosition === null ? video.currentTime : overridePosition;
    const position = Math.max(0, Math.min(duration, rawPosition));

    const payload = {
      positionSeconds: position,
      mediaDurationSeconds: duration,
      ended: Boolean(ended),
    };

    if (segment && segment.end > segment.start) {
      const start = Math.max(0, Math.min(duration, segment.start));
      const end = Math.max(start, Math.min(duration, segment.end));

      if (end > start) {
        payload.playedRange = { start, end };
      }
    }

    const request = queueRef.current.catch(() => {}).then(async () => {
      const response = await learningProgressApi.update(courseId, lessonId, payload);
      const data = response?.data;

      if (mountedRef.current) {
        setSaveError("");
        onSavedRef.current?.(data);
      }

      if (data?.newlyCompleted) {
        completedRef.current = true;

        if (mountedRef.current) {
          setIsCompleted(true);
          onCompletedRef.current?.(data);
        }
      }

      return data;
    });

    queueRef.current = request.catch((error) => {
      if (mountedRef.current) {
        setSaveError(
          error?.response?.data?.message ||
          "Không lưu được tiến độ. Vui lòng kiểm tra kết nối mạng."
        );
      }
    });

    lastSaveRef.current = Date.now();
    return request;
  };

  // Khôi phục vị trí khi trình duyệt đã biết thời lượng video.
  const handleLoadedMetadata = (event) => {
    const video = event.currentTarget;
    if (!Number.isFinite(video.duration) || video.duration <= 0) return;

    readyRef.current = true;
    const saved = Math.max(0, Number(initialPosition) || 0);
    const resume = completed ? 0 : Math.min(saved, Math.max(0, video.duration - 0.5));

    previousTimeRef.current = null;
    segmentRef.current = null;
    lastSaveRef.current = Date.now();

    if (resume > 0) {
      restoringRef.current = true;
      video.currentTime = resume;
      setResumedAt(resume);
    } else {
      restoringRef.current = false;
      setResumedAt(0);
    }
  };

  const handleTimeUpdate = (event) => {
    const video = event.currentTarget;
    if (!readyRef.current || restoringRef.current || video.seeking) return;

    recordPlayback(video);

    if (!video.paused && Date.now() - lastSaveRef.current >= 2000) {
      enqueueProgress(false);
    }
  };

  const handleSeeking = () => {
    if (!readyRef.current || restoringRef.current) return;

    // Lưu vị trí trước khi tua, không dùng đích đến làm thời gian đã xem.
    const previous = previousTimeRef.current;
    enqueueProgress(false, previous);
    previousTimeRef.current = null;
  };

  const handleSeeked = (event) => {
    restoringRef.current = false;
    previousTimeRef.current = event.currentTarget.currentTime;
  };

  const handlePause = (event) => {
    if (!readyRef.current || restoringRef.current || completedRef.current) return;

    if (!event.currentTarget.seeking) {
      recordPlayback(event.currentTarget);
    }

    enqueueProgress(false);
  };

  const handleEnded = async (event) => {
    if (finishedRef.current || completedRef.current) return;
    finishedRef.current = true;

    const video = event.currentTarget;
    if (readyRef.current && !restoringRef.current) {
      // Ghi nhận nốt phần cuối, kể cả khi trình duyệt đã phát sự kiện pause.
      recordPlayback(video);
    }

    try {
      const result = await enqueueProgress(true, video.currentTime, video);
      if (!result?.newlyCompleted && !result?.progress?.completed) {
        finishedRef.current = false;
        if (mountedRef.current) {
          setSaveError(
            "Video đã kết thúc nhưng chưa ghi nhận đủ 95% nội dung đã phát. " +
            "Hãy xem lại những đoạn còn thiếu để hoàn thành bài."
          );
        }
      }
    } catch {
      finishedRef.current = false;
    }
  };

  useEffect(() => {
    mountedRef.current = true;

    const handleVisibilityChange = () => {
      const video = videoRef.current;
      if (document.visibilityState === "hidden" && video && readyRef.current && !completedRef.current) {
        if (!video.paused && !video.seeking) recordPlayback(video);
        enqueueProgress(false, null, video);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      const video = videoRef.current;
      if (video && readyRef.current && !completedRef.current && !restoringRef.current) {
        enqueueProgress(false, null, video);
      }
      mountedRef.current = false;
    };
    // Key của component theo lessonId, nên effect chỉ cần thực hiện khi đổi bài.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId, lessonId]);

  return (
    <div className="tracked-video-wrapper">
      <div className="watch-player">
        <video
          ref={videoRef}
          src={lesson.videoUrl}
          controls
          playsInline
          preload="metadata"
          controlsList="nodownload"
          onLoadedMetadata={handleLoadedMetadata}
          onPlay={(event) => {
            if (!restoringRef.current) {
              previousTimeRef.current = event.currentTarget.currentTime;
            }
          }}
          onTimeUpdate={handleTimeUpdate}
          onPause={handlePause}
          onSeeking={handleSeeking}
          onSeeked={handleSeeked}
          onEnded={handleEnded}
        >
          Trình duyệt không hỗ trợ video này.
        </video>
      </div>

      {resumedAt > 0 && !isCompleted && (
        <div className="tracked-resume-notice">
          <RotateCcw size={17} />
          Đã tiếp tục video từ <strong>{formatTime(resumedAt)}</strong>
        </div>
      )}

      {isCompleted && (
        <div className="tracked-complete-notice">
          <CheckCircle2 size={20} />
          <div>
            <strong>Đã hoàn thành bài học!</strong>
            <span>Bài tiếp theo đã mở khóa. Bạn có thể xem lại bài này bất cứ lúc nào.</span>
          </div>
        </div>
      )}

      {saveError && (
        <div className="tracked-save-error" role="alert">
          <AlertCircle size={17} />
          <span>{saveError}</span>
        </div>
      )}
    </div>
  );
}
