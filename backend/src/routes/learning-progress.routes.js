
import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/role.middleware.js";

import {
  getCourseProgress,
  getMyLearningProgress,
  updateLessonProgress,
} from "../services/learning-progress.service.js";

const router = Router();

router.use(authenticate, authorize("student"));

const handleError = (res, error) => {
  console.error("Learning Progress Error:", error);
  return res.status(error.statusCode || 500).json({
    success: false,
    message: error.statusCode ? error.message : "Không thể xử lý tiến độ học tập.",
  });
};

// Tiến độ tất cả khóa học của học viên.
router.get("/mine", async (req, res) => {
  try {
    const data = await getMyLearningProgress(req.user.id);
    return res.json({ success: true, data });
  } catch (error) {
    return handleError(res, error);
  }
});

// Tiến độ một khóa học, bao gồm trạng thái từng bài.
router.get("/:courseId", async (req, res) => {
  try {
    const data = await getCourseProgress(req.user.id, req.params.courseId);
    return res.json({ success: true, data });
  } catch (error) {
    return handleError(res, error);
  }
});

// Lưu vị trí đang xem và các đoạn video đã phát.
router.patch("/:courseId/lessons/:lessonId", async (req, res) => {
  try {
    const { courseId, lessonId } = req.params;
    const data = await updateLessonProgress(req.user.id, courseId, lessonId, req.body);

    return res.json({
      success: true,
      message: data.newlyCompleted ? "Đã hoàn thành bài học và mở khóa bài tiếp theo." : "Đã lưu tiến độ học tập.",
      data,
    });
  } catch (error) {
    return handleError(res, error);
  }
});

export default router;
