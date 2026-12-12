
import { Router } from "express";
import mongoose from "mongoose";
import { Comment, Lesson } from "../models/index.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/role.middleware.js";
import { requireCourseContentAccess } from "../middlewares/course-access.middleware.js";

const router = Router({ mergeParams: true });

router.use(
  authenticate,
  authorize("student", "instructor", "admin"),
  requireCourseContentAccess
);

const respondError = (res, error) => {
  console.error("Lesson comment error:", error);
  return res.status(500).json({
    success: false,
    message: "Không thể xử lý bình luận.",
  });
};

const checkLesson = async (req, res, next) => {
  const { sectionId, lessonId } = req.params;

  if (
    !mongoose.isValidObjectId(sectionId) ||
    !mongoose.isValidObjectId(lessonId)
  ) {
    return res.status(400).json({
      success: false,
      message: "Bài học không hợp lệ.",
    });
  }

  try {
    const lesson = await Lesson.findOne({
      _id: lessonId,
      section: sectionId,
      course: req.course._id,
      ...(req.user.role === "student" ? { moderationStatus: "approved" } : {}),
    }).select("_id");

    if (!lesson) {
      return res.status(404).json({
        success: false,
        message: "Không tìm thấy bài học.",
      });
    }

    req.lesson = lesson;
    return next();
  } catch (error) {
    return respondError(res, error);
  }
};

router.use(checkLesson);

// Lấy bình luận mới nhất.
router.get("/", async (req, res) => {
  try {
    const page = Math.min(
      1000,
      Math.max(1, Number.parseInt(req.query.page, 10) || 1)
    );

    const limit = 20;
    const filter = {
      lesson: req.lesson._id,
      course: req.course._id,
      moderationStatus: "visible",
    };

    const [comments, total] = await Promise.all([
      Comment.find(filter)
        .populate("author", "fullName avatarUrl role")
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Comment.countDocuments(filter),
    ]);

    return res.json({
      success: true,
      data: {
        comments,
        total,
        page,
        hasMore: page * limit < total,
      },
    });
  } catch (error) {
    return respondError(res, error);
  }
});

// Đăng bình luận hoặc trả lời bình luận.
router.post("/", async (req, res) => {
  try {
    const content = req.body?.content;

    if (
      typeof content !== "string" ||
      !content.trim() ||
      content.trim().length > 5000
    ) {
      return res.status(400).json({
        success: false,
        message: "Bình luận phải có từ 1 đến 5000 ký tự.",
      });
    }

    let parent = null;

    if (req.body?.parentId) {
      if (!mongoose.isValidObjectId(req.body.parentId)) {
        return res.status(400).json({
          success: false,
          message: "Bình luận được trả lời không hợp lệ.",
        });
      }

      const parentComment = await Comment.findOne({
        _id: req.body.parentId,
        lesson: req.lesson._id,
        course: req.course._id,
        moderationStatus: "visible",
      }).select("_id");

      if (!parentComment) {
        return res.status(404).json({
          success: false,
          message: "Không tìm thấy bình luận cần trả lời.",
        });
      }

      parent = parentComment._id;
    }

    const comment = await Comment.create({
      lesson: req.lesson._id,
      course: req.course._id,
      author: req.user.id,
      parent,
      content: content.trim(),
      moderationStatus: "visible",
    });

    await comment.populate(
      "author",
      "fullName avatarUrl role"
    );

    return res.status(201).json({
      success: true,
      message: "Đã đăng bình luận.",
      data: comment,
    });
  } catch (error) {
    return respondError(res, error);
  }
});

// Người viết, giảng viên sở hữu khóa học và Admin có quyền xóa.
router.delete("/:commentId", async (req, res) => {
  try {
    const { commentId } = req.params;

    if (!mongoose.isValidObjectId(commentId)) {
      return res.status(400).json({
        success: false,
        message: "Bình luận không hợp lệ.",
      });
    }

    const comment = await Comment.findOne({
      _id: commentId,
      lesson: req.lesson._id,
      course: req.course._id,
    });

    if (!comment) {
      return res.status(404).json({
        success: false,
        message: "Không tìm thấy bình luận.",
      });
    }

    const isAuthor =
      String(comment.author) === String(req.user.id);

    const isOwner =
      req.user.role === "instructor" &&
      String(req.course.instructor) === String(req.user.id);

    if (!isAuthor && !isOwner && req.user.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Bạn không có quyền xóa bình luận này.",
      });
    }

    await comment.deleteOne();

    return res.json({
      success: true,
      message: "Đã xóa bình luận.",
    });
  } catch (error) {
    return respondError(res, error);
  }
});

export default router;
