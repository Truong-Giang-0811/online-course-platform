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

export const startVideoExtraction = async (jobId) => {
  const { baseUrl, apiKey } = getAiServiceConfig();
  let response;
  try {
    response = await fetch(`${baseUrl}/api/v1/videos/jobs/${encodeURIComponent(jobId)}/start`, {
      method: "POST", headers: { "X-AI-Service-Key": apiKey }, signal: AbortSignal.timeout(15000),
    });
  } catch (cause) {
    const error = new Error("Không thể yêu cầu AI Service xử lý video.");
    error.statusCode = 502;
    error.cause = cause;
    throw error;
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.detail || "Không thể bắt đầu xử lý video.");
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
    if (!response.ok) throw new Error(`AI Service HTTP ${response.status}`);
    return await response.json();
  } catch (cause) {
    const error = new Error("Không thể kiểm tra trạng thái xử lý video tại AI Service.");
    error.statusCode = 502;
    error.cause = cause;
    throw error;
  }
};
