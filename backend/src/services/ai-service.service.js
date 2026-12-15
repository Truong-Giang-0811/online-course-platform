import Lesson from "../models/lesson.model.js";
import { resourceReviewStatuses } from "../models/resource-upload.model.js";

const getAiServiceConfig = () => {
  const baseUrl = process.env.AI_SERVICE_URL;
  const apiKey = process.env.AI_SERVICE_API_KEY;
  if (!baseUrl || !apiKey) {
    const error = new Error("AI Service chưa được cấu hình (AI_SERVICE_URL / AI_SERVICE_API_KEY). ");
    error.statusCode = 503;
    throw error;
  }
  return { baseUrl: baseUrl.replace(/\/+$/, ""), apiKey };
};

export const reviewResourceContent = async (buffer, type) => {
  if (!["pdf", "txt"].includes(type)) {
    return { status: "needs_review", reason: "Quản trị viên cần kiểm tra nội dung của định dạng tài liệu này." };
  }
  if (buffer.length > 10 * 1024 * 1024) {
    return { status: "needs_review", reason: "Tài liệu vượt giới hạn 10 MB của kiểm duyệt nội dung bằng AI." };
  }

  try {
    const { baseUrl, apiKey } = getAiServiceConfig();
    const response = await fetch(`${baseUrl}/api/v1/resources/moderation?file_type=${type}`, {
      method: "POST",
      headers: { "Content-Type": "application/octet-stream", "X-AI-Service-Key": apiKey },
      body: buffer,
      signal: AbortSignal.timeout(75000),
    });
    if (!response.ok) throw new Error(`AI Service HTTP ${response.status}`);
    const { status, reason } = await response.json();
    if (!resourceReviewStatuses.includes(status) || typeof reason !== "string" || !reason.trim()) {
      throw new Error("Kết quả kiểm duyệt tài liệu không hợp lệ.");
    }
    return { status, reason: reason.trim().slice(0, 500) };
  } catch (error) {
    console.warn("Không thể hoàn tất kiểm duyệt AI cho tài liệu.", error.message);
    return { status: "needs_review", reason: "AI chưa kiểm tra được nội dung. Quản trị viên cần kiểm tra tài liệu." };
  }
};

export const ingestLessonVideo = async ({ courseId, lesson }) => {
  if (!lesson) {
    const error = new Error("Không tìm thấy bài học.");
    error.statusCode = 404;
    throw error;
  }
  if (lesson.videoProvider !== "cloudinary" || !lesson.videoUrl || !lesson.videoPublicId) {
    const error = new Error("Bài học chưa có video Cloudinary hợp lệ.");
    error.statusCode = 400;
    throw error;
  }

  const { baseUrl, apiKey } = getAiServiceConfig();
  let response;
  try {
    response = await fetch(`${baseUrl}/api/v1/videos/ingest`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-AI-Service-Key": apiKey,
      },
      body: JSON.stringify({
        course_id: String(courseId),
        lesson_id: String(lesson._id),
        video_url: lesson.videoUrl,
        public_id: lesson.videoPublicId,
      }),
      signal: AbortSignal.timeout(5 * 60 * 1000),
    });
  } catch (cause) {
    const error = new Error("Không thể kết nối AI Service để tiếp nhận video.");
    error.statusCode = 502;
    error.cause = cause;
    throw error;
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.detail || payload.message || "AI Service từ chối tiếp nhận video.");
    error.statusCode = response.status >= 500 ? 502 : response.status;
    throw error;
  }
  return payload;
};

export const startVideoModeration = async (jobId) => {
  const { baseUrl, apiKey } = getAiServiceConfig();
  let response;
  try {
    response = await fetch(`${baseUrl}/api/v1/videos/jobs/${encodeURIComponent(jobId)}/moderation/start`, {
      method: "POST", headers: { "X-AI-Service-Key": apiKey }, signal: AbortSignal.timeout(15000),
    });
  } catch (cause) {
    const error = new Error("Không thể yêu cầu AI Service kiểm duyệt video.");
    error.statusCode = 502;
    error.cause = cause;
    throw error;
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.detail || "Không thể bắt đầu kiểm duyệt video.");
    error.statusCode = 502;
    throw error;
  }
  return payload;
};

export const getVideoJob = async (jobId) => {
  const { baseUrl, apiKey } = getAiServiceConfig();
  try {
    const response = await fetch(`${baseUrl}/api/v1/videos/jobs/${encodeURIComponent(jobId)}`, {
      headers: { "X-AI-Service-Key": apiKey }, signal: AbortSignal.timeout(15000),
    });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`AI Service HTTP ${response.status}`);
    return await response.json();
  } catch (cause) {
    const error = new Error("Không thể kiểm tra trạng thái xử lý video tại AI Service.");
    error.statusCode = 502;
    error.cause = cause;
    throw error;
  }
};
export const getLessonVideoJob = async (lesson) => {
  if (!lesson?.aiJobId || !lesson.videoUrl || lesson.videoProvider !== "cloudinary" ||
      lesson.aiVideoPublicId !== lesson.videoPublicId) return null;
  const job = await getVideoJob(lesson.aiJobId);
  if (!job || job.lesson_id !== String(lesson._id) || job.course_id !== String(lesson.course) ||
      new URL(job.original_url).href !== new URL(lesson.videoUrl).href) return null;
  return job;
};

export const askLessonVideo = async (lesson, body) => {
  const question = typeof body?.question === "string" ? body.question.trim() : "";
  const previousQuestions = body?.previous_questions ?? [];
  if (!question || [...question].length > 1000 || !Array.isArray(previousQuestions) ||
      previousQuestions.length > 2 || previousQuestions.some((value) =>
        typeof value !== "string" || !value.trim() || [...value.trim()].length > 1000)) {
    throw Object.assign(new Error("Nhập câu hỏi từ 1 đến 1.000 ký tự và tối đa hai câu hỏi trước đó."), { statusCode: 400 });
  }

  const job = await getLessonVideoJob(lesson);
  if (!job) {
    throw Object.assign(new Error("Video này chưa có dữ liệu cho trợ lý học tập."), { statusCode: 409 });
  }

  const { baseUrl, apiKey } = getAiServiceConfig();
  let response;
  let data;
  try {
    response = await fetch(`${baseUrl}/api/v1/videos/jobs/${encodeURIComponent(job.job_id)}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-AI-Service-Key": apiKey },
      body: JSON.stringify({ question, previous_questions: previousQuestions.map((value) => value.trim()) }),
      signal: AbortSignal.timeout(85000),
    });
    data = await response.json();
  } catch (cause) {
    const timedOut = cause.name === "TimeoutError";
    throw Object.assign(new Error(timedOut ? "Trợ lý phản hồi quá lâu. Hãy thử lại." : "Không thể nhận phản hồi từ trợ lý học tập.", { cause }), {
      statusCode: timedOut ? 504 : 502,
    });
  }

  if (response.status === 202 && data?.status === "preparing") return data;
  if (response.ok && ["answered", "insufficient_context"].includes(data?.status) &&
      typeof data.answer === "string" && Array.isArray(data.citations)) return data;

  const knownStatus = [409, 429, 502, 503, 504].includes(response.status);
  throw Object.assign(new Error(knownStatus && typeof data?.detail === "string"
    ? data.detail : "Trợ lý học tập chưa thể xử lý câu hỏi này."), { statusCode: knownStatus ? response.status : 502 });
};

export const ensureLessonVideoJob = async (lesson) => {
  const existing = await getLessonVideoJob(lesson);
  if (existing && !["failed", "downloading"].includes(existing.status)) return existing.job_id;

  const job = await ingestLessonVideo({ courseId: lesson.course, lesson });
  const assigned = await Lesson.updateOne(
    {
      _id: lesson._id,
      videoProvider: "cloudinary",
      videoPublicId: lesson.videoPublicId,
      videoUrl: lesson.videoUrl,
      aiJobId: lesson.aiJobId || { $in: ["", null] },
    },
    { $set: { aiJobId: job.job_id, aiVideoPublicId: lesson.videoPublicId } },
    { timestamps: false },
  );
  if (assigned.matchedCount) return job.job_id;

  const currentLesson = await Lesson.findById(lesson._id);
  if (currentLesson?.videoUrl === lesson.videoUrl && currentLesson.videoPublicId === lesson.videoPublicId) {
    const current = await getLessonVideoJob(currentLesson);
    if (current && !["failed", "downloading"].includes(current.status)) return current.job_id;
  }
  const error = new Error("Video bài học đã thay đổi. Hãy tải lại trang và thử lại.");
  error.statusCode = 409;
  throw error;
};

export const getLessonVideoModeration = async (lesson) => {
  const job = await getLessonVideoJob(lesson);
  if (!job) return { status: "not_started" };

  const progress = { extractionStatus: job.status, jobId: job.job_id };
  if (["queued", "processing"].includes(job.moderation_status)) {
    return { ...progress, status: job.moderation_status };
  }
  if (job.status === "extraction_completed") {
    const { baseUrl, apiKey } = getAiServiceConfig();
    try {
      const response = await fetch(`${baseUrl}/api/v1/videos/jobs/${encodeURIComponent(job.job_id)}/moderation`, {
        headers: { "X-AI-Service-Key": apiKey }, signal: AbortSignal.timeout(15000),
      });
      if (response.ok) return { ...progress, status: "completed", result: await response.json() };
      if (![404, 409].includes(response.status)) throw new Error(`AI Service HTTP ${response.status}`);
    } catch (cause) {
      const error = new Error("Không thể đọc kết quả kiểm duyệt video.");
      error.statusCode = 502;
      error.cause = cause;
      throw error;
    }
  }
  if (job.moderation_status === "failed" || ["failed", "extraction_failed"].includes(job.status)) {
    return { ...progress, status: "failed", error: job.moderation_error || "Không thể trích xuất video." };
  }
  return { ...progress, status: "not_started" };
};
