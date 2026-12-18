import { Course, Lesson } from "../models/index.js";
import { ensureLessonVideoJob, getLessonVideoModeration, startVideoModeration } from "./ai-service.service.js";

const CHECK_INTERVAL_MS = 5000;
const CLAIM_DURATION_MS = 7 * 60 * 1000;
const MODERATION_TIMEOUT_MS = 3 * 60 * 60 * 1000;
const MAX_PARALLEL_LESSONS = 4;

const fail = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  throw error;
};

const needsReview = (moderationReason) => ({ moderationStatus: "needs_review", moderationReason });

const syncCourseModeration = async (courseId) => {
  const undecided = await Lesson.find({ course: courseId, moderationStatus: { $ne: "approved" } })
    .select("title moderationStatus moderationReason").lean();
  const rejected = undecided.find((lesson) => lesson.moderationStatus === "rejected");
  let changes;
  if (rejected) {
    changes = {
      status: "rejected",
      moderationStatus: "rejected",
      rejectionReason: `${rejected.title}: ${rejected.moderationReason}`.slice(0, 2000),
    };
  } else if (undecided.some((lesson) => lesson.moderationStatus === "needs_review")) {
    changes = { moderationStatus: "needs_review" };
  } else if (!undecided.length && await Lesson.exists({ course: courseId, moderationStatus: "approved" })) {
    changes = { status: "published", moderationStatus: "approved", publishedAt: new Date() };
  } else {
    changes = { moderationStatus: "pending" };
  }

  await Course.updateOne(
    { _id: courseId, status: "pending", moderationStatus: { $ne: changes.moderationStatus } },
    { $set: changes },
  );
};

const assessLesson = async (lesson, startedAt) => {
  if (lesson.videoProvider !== "cloudinary" || !lesson.videoUrl || !lesson.videoPublicId) {
    return needsReview("Quản trị viên cần kiểm tra nội dung bài học và các liên kết đính kèm.");
  }

  const progress = await getLessonVideoModeration(lesson);
  if (progress.status === "completed") {
    if (progress.result?.status === "flagged") return needsReview("AI phát hiện dấu hiệu vi phạm trong video.");
    if (progress.result?.status !== "pass") return needsReview("AI chưa đủ căn cứ để duyệt video.");
    if (lesson.content?.trim() || lesson.resources?.length) {
      return needsReview("Video đạt kiểm duyệt AI. Quản trị viên cần kiểm tra văn bản và tài liệu của bài học.");
    }
    return { moderationStatus: "approved", moderationSource: "ai", moderationReason: "" };
  }

  if (progress.status === "failed") return needsReview(progress.error || "AI không xử lý được video.");
  if (Date.now() - startedAt.getTime() >= MODERATION_TIMEOUT_MS) {
    return needsReview("AI chưa trả kết quả trong thời gian xử lý. Quản trị viên cần kiểm tra bài học.");
  }

  if (progress.status === "not_started") {
    await startVideoModeration(await ensureLessonVideoJob(lesson));
  }
  return null;
};

const moderateLesson = async (lesson, now) => {
  const leaseUntil = new Date(now.getTime() + CLAIM_DURATION_MS);
  const startedAt = lesson.moderationStartedAt || now;
  const revision = {
    _id: lesson._id,
    updatedAt: lesson.updatedAt ?? null,
    moderationStatus: { $in: ["pending", null] },
  };
  const claim = await Lesson.updateOne(
    { ...revision, moderationCheckAfter: lesson.moderationCheckAfter ?? null },
    { $set: { moderationCheckAfter: leaseUntil, moderationStartedAt: startedAt } },
    { timestamps: false },
  );
  if (!claim.modifiedCount) return;

  let decision;
  try {
    decision = await assessLesson(lesson, startedAt);
  } catch (error) {
    console.error(`Không thể kiểm duyệt bài học ${lesson._id}.`, error);
    decision = needsReview("Không thể hoàn tất kiểm duyệt AI. Quản trị viên cần kiểm tra bài học.");
  }

  await Lesson.updateOne(
    { ...revision, moderationCheckAfter: leaseUntil },
    { $set: decision ? { ...decision, moderationCheckAfter: null } : {
      moderationCheckAfter: new Date(Date.now() + CHECK_INTERVAL_MS),
    } },
    { timestamps: Boolean(decision) },
  );
};

export const reviewLessonModeration = async (course, lesson, input, user) => {
  if (user.role !== "admin") fail("Chỉ quản trị viên được duyệt bài học.", 403);
  if (course.status !== "pending") fail("Khóa học hiện không chờ kiểm duyệt.", 409);

  const { decision, reason, revision } = input || {};
  if (!["approved", "rejected"].includes(decision)) fail("Kết quả kiểm duyệt không hợp lệ.");
  const note = typeof reason === "string" ? reason.trim() : "";
  if ((decision === "rejected" && !note) || note.length > 2000) {
    fail("Vui lòng nhập lý do từ chối, tối đa 2000 ký tự.");
  }
  if (typeof revision !== "string" || revision !== lesson.updatedAt?.toISOString()) {
    fail("Bài học đã thay đổi. Hãy tải lại trang trước khi duyệt.", 409);
  }

  const reviewed = await Lesson.findOneAndUpdate(
    { _id: lesson._id, course: course._id, moderationStatus: "needs_review", updatedAt: lesson.updatedAt },
    { $set: { moderationStatus: decision, moderationReason: note, moderationSource: "admin" } },
    { returnDocument: "after" },
  );
  if (!reviewed) fail("Bài học không còn chờ quản trị viên duyệt.", 409);

  await syncCourseModeration(course._id);
  return reviewed;
};

export const runCourseModeration = async () => {
  const courses = await Course.find({ status: "pending" }).select("_id").lean();
  if (!courses.length) return;
  const courseIds = courses.map((course) => course._id);
  const now = new Date();
  const lessons = await Lesson.find({
    course: { $in: courseIds },
    moderationStatus: { $in: ["pending", null] },
    $or: [{ moderationCheckAfter: null }, { moderationCheckAfter: { $lte: now } }],
  }).sort({ moderationCheckAfter: 1, _id: 1 }).limit(MAX_PARALLEL_LESSONS).lean();

  const decisions = await Promise.allSettled(lessons.map((lesson) => moderateLesson(lesson, now)));
  const updates = await Promise.allSettled(courseIds.map(syncCourseModeration));
  for (const result of [...decisions, ...updates]) {
    if (result.status === "rejected") console.error("Lỗi đồng bộ kiểm duyệt khóa học.", result.reason);
  }
};

export const startCourseModerationWorker = async () => {
  await Course.updateMany(
    { status: "published", moderationStatus: { $ne: "approved" } },
    { $set: { status: "pending", moderationStatus: "pending", publishedAt: null } },
  );

  const poll = async () => {
    try {
      await runCourseModeration();
    } catch (error) {
      console.error("Lỗi hàng đợi kiểm duyệt khóa học.", error);
    } finally {
      setTimeout(poll, CHECK_INTERVAL_MS).unref();
    }
  };
  void poll();
};
