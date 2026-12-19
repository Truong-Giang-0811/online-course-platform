import { Fragment, useRef, useState } from "react";
import { uploadApi } from "../api/services";
import Alert from "./Alert";
import FileUploadButton from "./FileUploadButton";
import { ResourceContentReview } from "./LessonModeration";
import { MAX_FILE_MB, RESOURCE_ACCEPT, RESOURCE_TYPES, formatBytes } from "../utils/constants";
import { validateLesson } from "../utils/validation";
import { getYouTubeEmbedUrl, getYouTubeId } from "../utils/youtube";
import YouTubePlayer from "./YouTubePlayer";

const MAX_VIDEO_MB = 100;
const VIDEO_ACCEPT = ".mp4,.mov,.webm,.m4v,.mkv,video/mp4,video/quicktime,video/webm,video/x-m4v,video/x-matroska";

const toForm = (lesson) => ({
  title: lesson?.title || "",
  videoUrl: lesson?.videoUrl || "",
  videoProvider: lesson?.videoProvider === "cloudinary" ? "cloudinary" : (getYouTubeEmbedUrl(lesson?.videoUrl || "") ? "youtube" : (lesson?.videoProvider || "external")),
  videoPublicId: lesson?.videoPublicId || "",
  content: lesson?.content || "",
  durationSeconds: String(lesson?.durationSeconds ?? 0),
  isPreview: Boolean(lesson?.isPreview),
  resources: (lesson?.resources || []).map((resource) => ({
    name: resource.name,
    type: resource.type,
    url: resource.url,
    sizeBytes: resource.sizeBytes || 0,
    contentReview: resource.contentReview,
  })),
});

// Tạo payload đúng các trường mà lesson.service.js cho phép.
const toLessonPayload = (form) => ({
  title: form.title.trim(),
  videoUrl: form.videoUrl.trim(),
  videoProvider: form.videoProvider,
  videoPublicId: form.videoProvider === "cloudinary" ? form.videoPublicId : "",
  content: form.content,
  durationSeconds: Number(form.durationSeconds),
  isPreview: form.isPreview,
  resources: form.resources.map((r) => ({
    name: r.name.trim(),
    type: r.type,
    url: r.url.trim(),
    sizeBytes: Number(r.sizeBytes) || 0,
  })),
});

export default function LessonForm({ lesson, onSubmit, onCancel }) {
  const [form, setForm] = useState(() => toForm(lesson));
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [uploadingResource, setUploadingResource] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [videoFileName, setVideoFileName] = useState("");
  const videoInputRef = useRef(null);

  const update = (field) => (e) => {
    const value = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setForm((current) => ({ ...current, [field]: value,
      ...(field === "videoUrl" && current.videoProvider === "youtube" && getYouTubeId(current.videoUrl) !== getYouTubeId(value) ? { durationSeconds: "0" } : {}),
    }));
  };

  const embedUrl = form.videoProvider === "youtube" ? getYouTubeEmbedUrl(form.videoUrl) : null;

  const handleVideoUpload = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > MAX_VIDEO_MB * 1024 * 1024) {
      setError(`Video vượt quá ${MAX_VIDEO_MB}MB.`);
      return;
    }
    setUploadingVideo(true);
    setVideoFileName(file.name);
    setUploadProgress(0);
    setError("");
    try {
      const response = await uploadApi.video(file, (progressEvent) => {
        if (progressEvent.total) setUploadProgress(Math.round((progressEvent.loaded * 100) / progressEvent.total));
      });
      const video = response.data;
      setForm((current) => ({
        ...current,
        videoUrl: video.url,
        videoProvider: "cloudinary",
        videoPublicId: video.publicId,
        durationSeconds: video.durationSeconds > 0 ? String(video.durationSeconds) : current.durationSeconds,
      }));
    } catch (err) {
      setVideoFileName("");
      setError(err?.response?.data?.message || err.message || "Upload video thất bại.");
    } finally {
      setUploadingVideo(false);
      setUploadProgress(0);
    }
  };

  const updateResource = (index, field, value) => {
    setForm((current) => ({
      ...current,
      resources: current.resources.map((resource, i) => {
        if (i !== index) return resource;
        const updated = { ...resource, [field]: value };
        if (field === "url" && value !== resource.url) updated.contentReview = undefined;
        return updated;
      }),
    }));
  };

  const busy = submitting || uploadingVideo || uploadingResource;
  const handleSubmit = async (event) => {
    event.preventDefault();
    if (busy) return;
    const validationError = validateLesson(form);
    if (validationError) {
      setError(validationError);
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      await onSubmit(toLessonPayload(form));
    } catch (err) {
      setError(err?.response?.data?.message || err.message);
      setSubmitting(false);
    }
  };

  return (
    <form className="lesson-form" onSubmit={handleSubmit} noValidate aria-label="Biểu mẫu bài học">
      <Alert>{error}</Alert>
      <label>
        Tiêu đề bài học *
        <input value={form.title} maxLength={180} onChange={update("title")} />
      </label>
      <div className="form-row">
        <label>
          Nguồn video
          <select value={form.videoProvider} onChange={(event) => setForm((current) => ({
            ...current,
            videoProvider: event.target.value,
            videoUrl: "",
            videoPublicId: "",
            durationSeconds: "0",
          }))}>
            <option value="cloudinary">Upload video lên Cloudinary</option>
            <option value="youtube">Link YouTube</option>
            <option value="external">URL video bên ngoài</option>
          </select>
        </label>
        <label>
          Thời lượng (giây)
          <input type="number" min={0} value={form.durationSeconds} onChange={update("durationSeconds")} />
        </label>
      </div>
      {form.videoProvider === "cloudinary" ? (
        <div className="video-upload-field">
          <label htmlFor="lesson-video-upload">Chọn video bài giảng</label>
          <input id="lesson-video-upload" ref={videoInputRef} type="file" accept={VIDEO_ACCEPT} onChange={handleVideoUpload} disabled={uploadingVideo || submitting} hidden />
          <button type="button" className="btn btn-sm" onClick={() => videoInputRef.current?.click()} disabled={uploadingVideo || submitting}>Chọn tệp video</button>
          <p className="muted small">MP4, MOV, WEBM, M4V hoặc MKV · tối đa {MAX_VIDEO_MB}MB. Video sẽ được tải lên Cloudinary ngay sau khi chọn.</p>
          {videoFileName && <p className="small">Tệp video: {videoFileName}</p>}
          {uploadingVideo && <p className="muted small">Đang upload video: {uploadProgress}%</p>}
          {form.videoUrl &&
            form.videoProvider === "cloudinary" &&
            !uploadingVideo && (
              <p className="small">
                Video đã được tải lên thành công.
                Bạn có thể xem trước ngay bên dưới.
              </p>
            )}
        </div>
      ) : (
        <label>
          {form.videoProvider === "youtube" ? "YouTube URL" : "Video URL"}
          <input value={form.videoUrl} placeholder="https://..." onChange={update("videoUrl")} />
        </label>
      )}
      {embedUrl ? (
        <div className="lesson-youtube-preview">
          <YouTubePlayer key={embedUrl} videoUrl={form.videoUrl} title="Xem trước video YouTube" onDuration={(seconds) => {
            setForm((current) => ({ ...current, durationSeconds: String(Math.round(seconds)) }));
          }} />
          <p className="muted small">Phát video để tự động lấy thời lượng, hoặc nhập đúng thời lượng bằng giây.</p>
        </div>
      ) : form.videoProvider === "cloudinary" && form.videoUrl ? (
        <video className="video-preview" src={form.videoUrl} controls preload="metadata" />
      ) : null}
      <label>
        Nội dung
        <textarea rows={4} value={form.content} onChange={update("content")} />
      </label>
      <label className="checkbox">
        <input type="checkbox" checked={form.isPreview} onChange={update("isPreview")} />
        Cho phép khách xem thử bài học sau khi khóa học được duyệt
      </label>

      <fieldset>
        <legend>Tài liệu đính kèm</legend>
        {form.resources.map((resource, index) => (
          <Fragment key={index}>
            <div className="resource-row">
              <input
                aria-label={`Tên tài liệu ${index + 1}`}
                placeholder="Tên"
                value={resource.name}
                onChange={(e) => updateResource(index, "name", e.target.value)}
              />
              <select value={resource.type} onChange={(e) => updateResource(index, "type", e.target.value)}>
                {RESOURCE_TYPES.map((type) => (
                  <option key={type}>{type}</option>
                ))}
              </select>
              <input
                aria-label={`URL tài liệu ${index + 1}`}
                placeholder="https://..."
                value={resource.url}
                onChange={(e) => updateResource(index, "url", e.target.value)}
              />
              <span className="muted small">{resource.sizeBytes > 0 ? formatBytes(resource.sizeBytes) : ""}</span>
              <button
                type="button"
                className="btn btn-sm btn-danger"
                aria-label={`Xóa tài liệu ${index + 1}`}
                onClick={() => setForm((current) => ({ ...current, resources: current.resources.filter((_, i) => i !== index) }))}
              >
                ✕
              </button>
            </div>
            <ResourceContentReview review={resource.contentReview} />
          </Fragment>
        ))}
        <div className="actions">
          <FileUploadButton
            label="Tải file lên"
            busyLabel="Đang quét và kiểm tra tài liệu…"
            accept={RESOURCE_ACCEPT}
            maxSizeMb={MAX_FILE_MB}
            upload={uploadApi.file}
            onUploaded={(resource) => setForm((current) => ({ ...current, resources: [...current.resources, resource] }))}
            onError={setError}
            onUploadingChange={setUploadingResource}
            disabled={submitting}
          />
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setForm({ ...form, resources: [...form.resources, { name: "", type: "pdf", url: "", sizeBytes: 0 }] })}
          >
            + Thêm link tài liệu
          </button>
          <span className="muted small">PDF, Word, PowerPoint, Excel, ZIP, RAR, TXT · tối đa {MAX_FILE_MB}MB</span>
        </div>
      </fieldset>

      <div className="actions">
        <button className="btn btn-primary" disabled={busy}>
          {lesson ? "Lưu bài học" : "Thêm bài học"}
        </button>
        <button type="button" className="btn" onClick={onCancel}>
          Hủy
        </button>
      </div>
    </form>
  );
}
