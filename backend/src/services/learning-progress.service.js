
import mongoose from "mongoose";
import { Enrollment, Section, Lesson, LessonProgress } from "../models/index.js";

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

const getOrderedLessons = async (courseId) => {
  const [sections, lessons] = await Promise.all([
    Section.find({ course: courseId })
      .select("_id title order")
      .sort({ order: 1, createdAt: 1, _id: 1 })
      .lean(),
    Lesson.find({ course: courseId })
      .select("_id section title order durationSeconds")
      .sort({ order: 1, createdAt: 1, _id: 1 })
      .lean(),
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
    if (last && range.start <= last.end + 0.25) {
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
  return Math.min(100, Math.round((watched / duration) * 10000) / 100);
};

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

  const progressMap = new Map(rows.map((item) => [toId(item.lesson), item]));
  const firstIncompleteIndex = lessons.findIndex(
    (lesson) => !progressMap.get(toId(lesson))?.completed
  );

  const allCompleted = lessons.length > 0 && firstIncompleteIndex === -1;
  const completedLessons = lessons.filter(
    (lesson) => progressMap.get(toId(lesson))?.completed
  ).length;

  const currentIndex = allCompleted ? 0 : Math.max(0, firstIncompleteIndex);
  const currentLesson = lessons[currentIndex] || null;
  const currentRow = currentLesson ? progressMap.get(toId(currentLesson)) : null;

  const data = {
    courseId: toId(courseId),
    totalLessons: lessons.length,
    completedLessons,
    percentage: lessons.length ? Math.round(completedLessons / lessons.length * 100) : 0,
    isCompleted: allCompleted,
    continueLessonId: currentLesson ? toId(currentLesson) : null,
    continueSectionId: currentLesson ? toId(currentLesson.section) : null,
    continuePositionSeconds: allCompleted ? 0 : Number(currentRow?.lastPositionSeconds) || 0,
  };

  if (includeLessons) {
    data.lessons = lessons.map((lesson, index) => {
      const row = progressMap.get(toId(lesson));
      const duration = Number(lesson.durationSeconds) || 0;

      return {
        lessonId: toId(lesson),
        sectionId: toId(lesson.section),
        title: lesson.title,
        sectionTitle: lesson.sectionTitle,
        durationSeconds: duration,
        completed: Boolean(row?.completed),
        completedAt: row?.completedAt || null,
        lastPositionSeconds: Number(row?.lastPositionSeconds) || 0,
        watchedPercentage: calculateCoverage(
          mergeRanges(row?.watchedRanges || [], duration), duration
        ),
        isLocked: !allCompleted && !row?.completed && index > firstIncompleteIndex,
      };
    });
  }

  return data;
};

export const assertUnlockedLesson = async (studentId, courseId, lessonId) => {
  validateId(lessonId);

  const progress = await getCourseProgress(studentId, courseId, true);
  const lesson = progress.lessons.find((item) => item.lessonId === toId(lessonId));

  if (!lesson) fail("Bài học không thuộc khóa học này.", 404);
  if (lesson.isLocked) {
    fail("Bạn cần hoàn thành bài học trước để mở khóa bài này.", 403);
  }

  return lesson;
};

export const updateLessonProgress = async (studentId, courseId, lessonId, data) => {
  const entry = await assertUnlockedLesson(studentId, courseId, lessonId);

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    fail("Dữ liệu tiến độ không hợp lệ.");
  }

  const duration = resolveDuration(entry.durationSeconds, data.mediaDurationSeconds);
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

  const progress = await LessonProgress.findOneAndUpdate(
    { student: studentId, lesson: lessonId },
    {
      $setOnInsert: {
        student: studentId,
        course: courseId,
        lesson: lessonId,
      },
    },
    { upsert: true, returnDocument: "after", runValidators: true }
  );

  // Bài đã hoàn thành được giữ nguyên trạng thái.
  if (progress.completed) {
    return {
      progress,
      watchedPercentage: 100,
      newlyCompleted: false,
      courseProgress: await getCourseProgress(studentId, courseId, false),
    };
  }

  const ranges = mergeRanges(
    playedRange
      ? [...(progress.watchedRanges || []), playedRange]
      : progress.watchedRanges || [],
    duration
  );

  const watchedPercentage = calculateCoverage(ranges, duration);
  const nearEnd = position >= duration - Math.max(0.5, duration * 0.01);
  const newlyCompleted =
    data.ended === true &&
    nearEnd &&
    watchedPercentage >= COMPLETION_THRESHOLD;

  progress.lastPositionSeconds = Math.min(duration, position);
  progress.lastWatchedAt = new Date();
  progress.watchedRanges = ranges;

  if (newlyCompleted) {
    progress.completed = true;
    progress.completedAt = new Date();
    progress.lastPositionSeconds = duration;
  }

  await progress.save();

  return {
    progress,
    watchedPercentage,
    newlyCompleted,
    courseProgress: await getCourseProgress(studentId, courseId, false),
  };
};

export const getMyLearningProgress = async (studentId) => {
  const enrollments = await Enrollment.find({
    student: studentId, status: "active",
  }).select("course").lean();

  return Promise.all(
    enrollments.map((item) => getCourseProgress(studentId, item.course, false))
  );
};
