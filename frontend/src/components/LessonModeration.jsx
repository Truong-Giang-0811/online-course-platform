import { useEffect, useState } from "react";
import { getErrorMessage } from "../api/client";
import { lessonApi } from "../api/services";
import { formatDuration } from "../utils/constants";
import Alert from "./Alert";

const results = { pass: "Đạt", flagged: "Phát hiện vi phạm", needs_review: "Cần người kiểm tra" };
const findings = { no_violation: "Đạt", violation: "Vi phạm", uncertain: "Chưa đủ bằng chứng" };
const criteria = {
  harassment_and_discrimination: "Quấy rối và phân biệt đối xử",
  sensitive_content: "Nội dung nhạy cảm",
  privacy: "Quyền riêng tư",
  fraud_and_harm: "Gian lận và gây hại",
  educational_relevance: "Mục đích giảng dạy",
};
const statusLabels = {
  pending: "Đang chờ kiểm duyệt",
  approved: "Đạt",
  needs_review: "Chờ quản trị viên duyệt",
  rejected: "Chưa đạt",
};
const resourceReviewLabels = {
  pass: "Nội dung đạt kiểm duyệt AI",
  flagged: "AI gắn cờ nội dung",
  needs_review: "Cần duyệt nội dung thủ công",
};

export function ResourceContentReview({ review }) {
  const label = resourceReviewLabels[review?.status];
  if (!label) return null;

  return (
    <p className="muted small">
      <strong>Đã quét mã độc · {label}</strong>
      {review.status === "needs_review" && review.reason && <span> · {review.reason}</span>}
    </p>
  );
}

export default function LessonModeration({ courseId, sectionId, lesson, reviewing, canReview, onChanged }) {
  const { _id: lessonId, moderationStatus = "pending", moderationReason, moderationSource } = lesson;
  const hasAi = lesson.videoProvider === "cloudinary" && Boolean(lesson.videoUrl);
  const awaitingAdmin = moderationStatus === "needs_review";
  const canDecide = canReview && awaitingAdmin;
  const [open, setOpen] = useState(false);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState("");
  const [retrying, setRetrying] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !hasAi) return;
    let closed = false;
    let timer;
    const load = async () => {
      try {
        const { data } = await lessonApi.getModeration(courseId, sectionId, lessonId);
        if (closed) return;
        setProgress(data);
        setError("");
        if (data.status === "queued" || data.status === "processing" || (data.status === "not_started" && reviewing && moderationStatus === "pending")) {
          timer = setTimeout(load, 3000);
        }
      } catch (err) {
        if (!closed) setError(getErrorMessage(err, "Không thể tải kết quả kiểm duyệt."));
      }
    };
    load();
    return () => {
      closed = true;
      clearTimeout(timer);
    };
  }, [courseId, sectionId, lessonId, hasAi, open, reloadKey, reviewing, moderationStatus]);

  const retry = async () => {
    setRetrying(true);
    setError("");
    try {
      const { data } = await lessonApi.retryModeration(courseId, sectionId, lessonId);
      setProgress({ status: data.status });
      setReloadKey((key) => key + 1);
      onChanged();
    } catch (err) {
      setError(getErrorMessage(err, "Không thể chạy kiểm duyệt."));
    } finally {
      setRetrying(false);
    }
  };

  const review = async (decision) => {
    setSaving(true);
    setError("");
    try {
      await lessonApi.reviewModeration(courseId, sectionId, lessonId, { decision, reason, revision: lesson.updatedAt });
      onChanged();
    } catch (err) {
      setError(getErrorMessage(err, "Không thể lưu kết quả kiểm duyệt."));
    } finally {
      setSaving(false);
    }
  };

  const status = progress?.status;
  const result = progress?.result;
  return (
    <details className="lesson-moderation" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        <span className={`badge lesson-moderation-${moderationStatus}`}>{statusLabels[moderationStatus]}</span>
        {moderationSource === "ai" && <span className="muted"> · AI</span>}
        {moderationSource === "admin" && <span className="muted"> · Quản trị viên</span>}
      </summary>
      {moderationReason && <p>{moderationReason}</p>}
      {hasAi && <div role="status">
        {!progress && !error && <p>Đang tải trạng thái…</p>}
        {status === "queued" && <p>Đang chờ xử lý…</p>}
        {status === "processing" && (
          <p>{progress.extractionStatus === "extraction_completed" ? "Đang chuẩn bị dữ liệu và chạy kiểm duyệt…" : "Đang trích xuất nội dung video…"}</p>
        )}
        {status === "not_started" && <p>Chưa có kết quả kiểm duyệt.</p>}
        {status === "failed" && <p>{progress.error}</p>}
        {result && <p><strong>Kiểm duyệt video bằng AI · {results[result.status]}</strong></p>}
      </div>}
      <Alert>{error}</Alert>
      {error && (
        <button type="button" className="btn btn-sm" onClick={() => setReloadKey((key) => key + 1)}>Tải lại trạng thái</button>
      )}
      {reviewing && awaitingAdmin && (status === "failed" || status === "not_started") && (
        <button type="button" className="btn btn-sm" disabled={retrying} onClick={retry}>
          {retrying ? "Đang gửi…" : "Thử lại kiểm duyệt AI"}
        </button>
      )}
      {result && (
        <ul>
          {result.findings.map((finding) => (
            <li key={finding.criterion_id}>
              <strong>{criteria[finding.criterion_id]} · {findings[finding.finding]}</strong>
              <p>{finding.reason}</p>
              {finding.evidence.map((evidence) => (
                <p key={`${evidence.chunk_id}-${evidence.source_kind}-${evidence.start_seconds}-${evidence.quote}`}>
                  {formatDuration(Math.floor(evidence.start_seconds))} – {formatDuration(Math.ceil(evidence.end_seconds))} · {evidence.quote}
                </p>
              ))}
            </li>
          ))}
        </ul>
      )}
      {canDecide && (
        <div className="lesson-review">
          <h3>Nội dung cần kiểm tra</h3>
          {lesson.videoUrl && (hasAi && open
            ? <video controls preload="none" src={lesson.videoUrl} />
            : <p><a href={lesson.videoUrl} target="_blank" rel="noreferrer">Mở video bài học</a></p>)}
          {lesson.content && <p className="lesson-review-content">{lesson.content}</p>}
          {lesson.resources?.length > 0 && (
            <ul>{lesson.resources.map((resource) => (
              <li key={resource._id || resource.url}>
                <a href={resource.url} target="_blank" rel="noreferrer">{resource.name}</a>
                <ResourceContentReview review={resource.contentReview} />
              </li>
            ))}</ul>
          )}
          <label>
            Lý do nếu từ chối
            <textarea value={reason} maxLength={2000} onChange={(event) => setReason(event.target.value)} />
          </label>
          <div className="actions">
            <button type="button" className="btn btn-sm btn-primary" disabled={saving} onClick={() => review("approved")}>Duyệt bài học</button>
            <button type="button" className="btn btn-sm btn-danger" disabled={saving || !reason.trim()} onClick={() => review("rejected")}>Từ chối bài học</button>
          </div>
        </div>
      )}
    </details>
  );
}
