
import mongoose from "mongoose";
import { Enrollment, Section, Lesson, LessonProgress } from "../models/index.js";
import { isTrackableVideo } from "../utils/lesson-video.js";

const COMPLETION_THRESHOLD = 95;
const MAX_RANGE_SECONDS = 10;

const fail = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  throw error;
};

const toId = (value) => String(value?._id || value || "");
const validateId = (id) => {
  if (!mongoose.isValidObjectId(id)) fail("ID không hợp lệ.", 400);
};

const validateEnrollment = async (studentId, courseId) => {
  validateId(courseId);
  const enrollment = await Enrollment.findOne({
    student: studentId, course: courseId, status: "active",
  }).lean();

  if (!enrollment) fail("Bạn không có quyền học khóa học này.", 403);
  return enrollment;
};

export const getProgressLessons = async (courseIds) => {
  const lessons = await Lesson.find({ course: { $in: courseIds }, moderationStatus: "approved" })
    .select("_id course section title order durationSeconds videoUrl videoProvider videoRevision")
    .sort({ order: 1, createdAt: 1, _id: 1 }).lean();
  return lessons.filter(isTrackableVideo);
};

export const isCurrentVideoProgress = (lesson, progress) => Boolean(lesson && progress) &&
  (progress.videoRevision || 0) === (lesson.videoRevision || 0);

export const progressPercentage = (completed, total) => total ? Math.floor(completed / total * 100) : 0;

const getOrderedLessons = async (courseId) => {
  const [sections, lessons] = await Promise.all([
    Section.find({ course: courseId })
      .select("_id title order")
      .sort({ order: 1, createdAt: 1, _id: 1 })
      .lean(),
    getProgressLessons([courseId]),
  ]);

  const bySection = new Map();
  for (const lesson of lessons) {
    const id = toId(lesson.section);
    if (!bySection.has(id)) bySection.set(id, []);
    bySection.get(id).push(lesson);
  }

  return sections.flatMap((section) =>
    (bySection.get(toId(section)) || []).map((lesson) => ({
      ...lesson,
      sectionTitle: section.title,
    }))
  );
};

const mergeRanges = (ranges, duration) => {
  const sorted = (ranges || [])
    .map((range) => ({
      start: Number(range.start),
      end: Number(range.end),
    }))
    .filter((range) =>
      Number.isFinite(range.start) &&
      Number.isFinite(range.end) &&
      range.end > range.start
    )
    .map((range) => ({
      start: Math.max(0, Math.min(duration, range.start)),
      end: Math.max(0, Math.min(duration, range.end)),
    }))
    .filter((range) => range.end > range.start)
    .sort((a, b) => a.start - b.start);

  const merged = [];
  for (const range of sorted) {
    const last = merged[merged.length - 1];
    if (last && range.start <= last.end) {
      last.end = Math.max(last.end, range.end);
    } else {
      merged.push({ ...range });
    }
  }

  return merged;
};

const calculateCoverage = (ranges, duration) => {
  if (!Number.isFinite(duration) || duration <= 0) return 0;
  const watched = ranges.reduce((sum, item) => sum + item.end - item.start, 0);
  return Math.min(100, watched / duration * 100);
};

const displayCoverage = (ranges, duration) => Math.floor(calculateCoverage(ranges, duration) * 100) / 100;

// Chỉ chấp nhận độ lệch thời lượng nhỏ giữa metadata của video và DB.
// Độ lệch lớn phải sửa thông tin bài học, không tự bỏ qua điều kiện hoàn thành.
const resolveDuration = (storedDuration, mediaDuration) => {
  const stored = Number(storedDuration);
  if (!Number.isFinite(stored) || stored <= 0) {
    fail("Bài học chưa có thời lượng video hợp lệ.", 422);
  }

  if (mediaDuration === undefined || mediaDuration === null) return stored;

  const actual = Number(mediaDuration);
  if (!Number.isFinite(actual) || actual <= 0) {
    fail("Thời lượng video không hợp lệ.");
  }

  const tolerance = Math.max(2, stored * 0.05);
  if (Math.abs(actual - stored) > tolerance) {
    fail(
      "Thời lượng video thực tế không khớp dữ liệu bài học. Vui lòng liên hệ giảng viên để cập nhật video.",
      422
    );
  }

  return actual;
};

export const getCourseProgress = async (studentId, courseId, includeLessons = true) => {
  await validateEnrollment(studentId, courseId);

  const lessons = await getOrderedLessons(courseId);
  const rows = await LessonProgress.find({
    student: studentId,
    course: courseId,
    lesson: { $in: lessons.map((item) => item._id) },
  }).lean();

  const lessonById = new Map(lessons.map((lesson) => [toId(lesson._id), lesson]));
  const progressMap = new Map(rows.filter((row) => {
    const lesson = lessonById.get(toId(row.lesson));
    return lesson && isCurrentVideoProgress(lesson, row);
  }).map((item) => [toId(item.lesson), item]));
  const firstIncompleteIndex = lessons.findIndex(
    (lesson) => !progressMap.get(toId(lesson))?.completed
  );

  const allCompleted = lessons.length > 0 && firstIncompleteIndex === -1;
  const completedLessons = lessons.filter(
    (lesson) => progressMap.get(toId(lesson))?.completed
  ).length;

  // Continue the most recently watched unfinished video, then the first unwatched video.
  const recent = lessons.filter((lesson) => {
    const row = progressMap.get(toId(lesson));
    return row?.lastWatchedAt && !row.completed;
  }).sort((a, b) => new Date(progressMap.get(toId(b)).lastWatchedAt) - new Date(progressMap.get(toId(a)).lastWatchedAt));
  const currentLesson = allCompleted ? lessons[0] : recent[0] || lessons[Math.max(0, firstIncompleteIndex)] || null;
  const currentRow = currentLesson ? progressMap.get(toId(currentLesson)) : null;

  const data = {
    courseId: toId(courseId),
    totalLessons: lessons.length,
    completedLessons,
    percentage: progressPercentage(completedLessons, lessons.length),
    isCompleted: allCompleted,
    continueLessonId: currentLesson ? toId(currentLesson) : null,
    continueSectionId: currentLesson ? toId(currentLesson.section) : null,
    continuePositionSeconds: allCompleted ? 0 : Number(currentRow?.lastPositionSeconds) || 0,
  };

  if (includeLessons) {
    data.lessons = lessons.map((lesson) => {
      const row = progressMap.get(toId(lesson));
      const duration = Number(row?.mediaDurationSeconds || lesson.durationSeconds) || 0;

      return {
        lessonId: toId(lesson),
        sectionId: toId(lesson.section),
        title: lesson.title,
        sectionTitle: lesson.sectionTitle,
        durationSeconds: duration,
        completed: Boolean(row?.completed),
        completedAt: row?.completedAt || null,
        lastPositionSeconds: Number(row?.lastPositionSeconds) || 0,
        watchedPercentage: displayCoverage(
          mergeRanges(row?.watchedRanges || [], duration), duration
        ),
        isLocked: false,
      };
    });
  }

  return data;
};

export const updateLessonProgress = async (studentId, courseId, lessonId, data) => {
  validateId(lessonId);
  await validateEnrollment(studentId, courseId);
  const lesson = await Lesson.findOne({ _id: lessonId, course: courseId, moderationStatus: "approved" })
    .select("durationSeconds videoUrl videoProvider videoRevision").lean();
  if (!lesson) fail("Không tìm thấy bài học trong khóa này.", 404);
  if (!isTrackableVideo(lesson)) fail("Bài học không có video hỗ trợ theo dõi tiến độ.", 422);

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    fail("Dữ liệu tiến độ không hợp lệ.");
  }
  const videoRevision = lesson.videoRevision || 0;
  if ((data.videoRevision ?? 0) !== videoRevision) fail("Video bài học đã thay đổi. Vui lòng tải lại trang.", 409);

  const duration = resolveDuration(lesson.durationSeconds, data.mediaDurationSeconds);
  const position = Number(data.positionSeconds);

  if (!Number.isFinite(position) || position < 0 || position > duration + 1) {
    fail("Vị trí video không hợp lệ.");
  }

  if (data.ended !== undefined && typeof data.ended !== "boolean") {
    fail("Trạng thái kết thúc video không hợp lệ.");
  }

  let playedRange = null;

  if (data.playedRange !== undefined) {
    const range = data.playedRange;

    if (!range || typeof range !== "object" || Array.isArray(range)) {
      fail("Khoảng thời gian đã phát không hợp lệ.");
    }

    const start = Number(range.start);
    const end = Number(range.end);

    if (
      !Number.isFinite(start) || !Number.isFinite(end) ||
      start < 0 || end <= start || end > duration + 1 ||
      end - start > MAX_RANGE_SECONDS + 0.1
    ) {
      fail("Khoảng thời gian video không hợp lệ.");
    }

    playedRange = { start, end };
  }

  const filter = { student: studentId, lesson: lessonId };
  // Use a compare-and-set revision so simultaneous updates from different tabs
  // merge watched ranges instead of overwriting each other's progress.
  for (let attempt = 0; attempt < 8; attempt += 1) {
    let progress;
    try {
      progress = await LessonProgress.findOneAndUpdate(filter, {
        $setOnInsert: { student: studentId, course: courseId, lesson: lessonId, videoRevision, createdAt: new Date() },
      }, { upsert: true, returnDocument: "after", runValidators: true, timestamps: false }).lean();
    } catch (error) {
      if (error.code === 11000) continue;
      throw error;
    }

    if ((progress.videoRevision || 0) > videoRevision) fail("Video bài học đã thay đổi. Vui lòng tải lại trang.", 409);
    const sameVideo = isCurrentVideoProgress(lesson, progress);
    if (sameVideo && progress.completed) {
      return { progress, watchedPercentage: 100, newlyCompleted: false, courseProgress: await getCourseProgress(studentId, courseId, false) };
    }

    const previousRanges = sameVideo ? progress.watchedRanges || [] : [];
    const ranges = mergeRanges(playedRange ? [...previousRanges, playedRange] : previousRanges, duration);
    const nearEnd = position >= duration - Math.max(0.5, duration * 0.01);
    const newlyCompleted = data.ended === true && nearEnd && calculateCoverage(ranges, duration) >= COMPLETION_THRESHOLD;

    const updated = await LessonProgress.findOneAndUpdate({
      _id: progress._id, progressRevision: progress.progressRevision ?? null,
    }, { $set: {
      progressRevision: (progress.progressRevision || 0) + 1,
      videoRevision, mediaDurationSeconds: duration,
      lastPositionSeconds: newlyCompleted ? duration : Math.min(duration, position),
      lastWatchedAt: new Date(), watchedRanges: ranges,
      completed: newlyCompleted, completedAt: newlyCompleted ? new Date() : null,
    } }, { returnDocument: "after", runValidators: true }).lean();

    if (updated) return {
      progress: updated, watchedPercentage: displayCoverage(ranges, duration), newlyCompleted,
      courseProgress: await getCourseProgress(studentId, courseId, false),
    };
  }
  fail("Tiến độ đang được cập nhật đồng thời. Vui lòng thử lại.", 409);
};

export const getMyLearningProgress = async (studentId) => {
  const enrollments = await Enrollment.find({
    student: studentId, status: "active",
  }).select("course").lean();

  return Promise.all(
    enrollments.map((item) => getCourseProgress(studentId, item.course, false))
  );
};
