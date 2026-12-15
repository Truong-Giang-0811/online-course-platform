import * as lessonService from "../services/lesson.service.js";
import { reviewLessonModeration } from "../services/course-moderation.service.js";
import {
  askLessonVideo,
  ensureLessonVideoJob,
  getLessonVideoModeration,
  ingestLessonVideo as requestVideoIngestion,
  startVideoModeration,
} from "../services/ai-service.service.js";
import { getCourseProgress } from "../services/learning-progress.service.js";

const handleError = (res, error) => {
  console.error("Lesson Controller Error:", error);
  return res.status(error.statusCode || 500).json({
    success: false,
    message: error.statusCode ? error.message : "Lỗi máy chủ khi xử lý bài học.",
  });
};


export const listLessons = async (req, res) => {
  try {
    const data = await lessonService.listLessons(req.course, req.params.sectionId);

    if (req.user.role !== "student") {
      return res.status(200).json({
        success: true,
        message: "Lấy danh sách bài học thành công.",
        data,
      });
    }

    const progress = await getCourseProgress(req.user.id, req.course._id);
    const lockedIds = new Set(
      progress.lessons.filter((item) => item.isLocked).map((item) => item.lessonId)
    );

    const safeData = data.map((lesson) => {
      const locked = lockedIds.has(String(lesson._id));

      if (!locked) return { ...lesson, isLocked: false };

      const { videoUrl, content, resources, videoPublicId, aiJobId, aiVideoPublicId, ...safeLesson } = lesson;

      return {
        ...safeLesson,
        isLocked: true,
        videoUrl: "",
        content: "",
        resources: [],
      };
    });

    return res.status(200).json({
      success: true,
      message: "Lấy danh sách bài học thành công.",
      data: safeData,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

export const getLessonById = async (req, res) => {
  try {
    const data = await lessonService.getLessonById(req.course, req.params.sectionId, req.params.lessonId, req.user);
    return res.status(200).json({ success: true, message: "Lấy chi tiết bài học thành công.", data });
  } catch (error) { return handleError(res, error); }
};

export const chatAboutLesson = async (req, res) => {
  if (!(req.course.price > 0)) {
    return res.status(403).json({ success: false, message: "Trợ lý học tập chỉ có trong khóa học trả phí." });
  }
  try {
    const lesson = await lessonService.getLessonForLearningChat(req.course, req.params.sectionId, req.params.lessonId, req.user);
    const data = await askLessonVideo(lesson, req.body);
    return res.status(data.status === "preparing" ? 202 : 200).json({ success: true, data });
  } catch (error) {
    if (error.statusCode && error.statusCode < 500) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    return handleError(res, error);
  }
};

export const createLesson = async (req, res) => {
  try {
    const data = await lessonService.createLesson(req.course, req.params.sectionId, req.body);
    return res.status(201).json({ success: true, message: "Tạo bài học thành công.", data });
  } catch (error) { return handleError(res, error); }
};

export const updateLesson = async (req, res) => {
  try {
    const data = await lessonService.updateLesson(req.course, req.params.sectionId, req.params.lessonId, req.body);
    return res.status(200).json({ success: true, message: "Cập nhật bài học thành công.", data });
  } catch (error) { return handleError(res, error); }
};

export const deleteLesson = async (req, res) => {
  try {
    const data = await lessonService.deleteLesson(req.course, req.params.sectionId, req.params.lessonId);
    return res.status(200).json({ success: true, message: "Xóa bài học thành công.", data });
  } catch (error) { return handleError(res, error); }
};

export const reorderLessons = async (req, res) => {
  try {
    const data = await lessonService.reorderLessons(req.course, req.params.sectionId, req.body);
    return res.status(200).json({ success: true, message: "Sắp xếp bài học thành công.", data });
  } catch (error) { return handleError(res, error); }
};


export const ingestLessonVideo = async (req, res) => {
  try {
    const lesson = await lessonService.getLessonById(
      req.course,
      req.params.sectionId,
      req.params.lessonId,
      req.user,
    );
    const data = await requestVideoIngestion({
      courseId: req.course._id,
      lesson,
    });
    return res.status(201).json({
      success: true,
      message: "Video đã được AI Service tiếp nhận thành công.",
      data,
    });
  } catch (error) {
    console.error("Lesson Video Ingestion Error:", error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode ? error.message : "Lỗi máy chủ khi gửi video đến AI Service.",
    });
  }
};

export const getModeration = async (req, res) => {
  try {
    const lesson = await lessonService.getLessonById(req.course, req.params.sectionId, req.params.lessonId, req.user);
    const data = await getLessonVideoModeration(lesson);
    return res.status(200).json({ success: true, data });
  } catch (error) { return handleError(res, error); }
};

export const retryModeration = async (req, res) => {
  try {
    if (!["pending", "published"].includes(req.course.status)) {
      return res.status(409).json({ success: false, message: "Hãy gửi khóa học đi kiểm duyệt trước khi chạy AI." });
    }
    const lesson = await lessonService.getLessonById(req.course, req.params.sectionId, req.params.lessonId, req.user);
    if (req.course.status === "pending" && lesson.moderationStatus !== "needs_review") {
      return res.status(409).json({ success: false, message: "Bài học hiện không cần chạy lại kiểm duyệt." });
    }
    const progress = await getLessonVideoModeration(lesson);
    if (req.course.status === "pending" && progress.status === "completed") {
      return res.status(409).json({ success: false, message: "AI đã có kết quả. Quản trị viên cần kiểm tra bài học này." });
    }
    const jobId = await ensureLessonVideoJob(lesson);
    const data = await startVideoModeration(jobId);
    if (req.course.status === "pending") {
      const { modifiedCount } = await lessonService.resetLessonModerationAfterRetry(lesson);
      if (!modifiedCount) return res.status(409).json({ success: false, message: "Trạng thái bài học đã thay đổi. Hãy tải lại trang." });
    }
    return res.status(202).json({ success: true, data });
  } catch (error) { return handleError(res, error); }
};

export const reviewModeration = async (req, res) => {
  try {
    const lesson = await lessonService.getLessonById(req.course, req.params.sectionId, req.params.lessonId, req.user);
    const data = await reviewLessonModeration(req.course, lesson, req.body, req.user);
    return res.status(200).json({ success: true, data });
  } catch (error) { return handleError(res, error); }
};
