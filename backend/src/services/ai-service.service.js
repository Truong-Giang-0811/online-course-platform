import Lesson from "../models/lesson.model.js";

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
