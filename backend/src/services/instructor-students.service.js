
import mongoose from "mongoose";
import {
  Course,
  Enrollment,
  LessonProgress,
} from "../models/index.js";
import { getProgressLessons, isCurrentVideoProgress, progressPercentage } from "./learning-progress.service.js";

const fail = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  throw error;
};

const toId = (value) => String(value?._id || value || "");

const verifyOwnership = async (instructorId, courseId) => {
  if (!mongoose.isValidObjectId(courseId)) {
    fail("ID khóa học không hợp lệ.", 400);
  }

  const course = await Course.findOne({
    _id: courseId,
    instructor: instructorId,
  })
    .select("_id title coverImageUrl status")
    .lean();

  if (!course) {
    fail("Không tìm thấy khóa học hoặc bạn không có quyền truy cập.", 404);
  }

  return course;
};

// ============================================================
// DASHBOARD GIẢNG VIÊN
// ============================================================

export const getOverview = async (instructorId) => {
  const courses = await Course.find({
    instructor: instructorId,
  })
    .select("_id title coverImageUrl status createdAt")
    .sort({ createdAt: -1, _id: -1 })
    .lean();

  const courseIds = courses.map((course) => course._id);

  if (courseIds.length === 0) {
    return {
      totalCourses: 0,
      publishedCourses: 0,
      activeEnrollments: 0,
      uniqueStudents: 0,
      courses: [],
    };
  }

  const [counts, uniqueStudentIds] = await Promise.all([
    Enrollment.aggregate([
      {
        $match: {
          course: { $in: courseIds },
          status: "active",
        },
      },
      {
        $group: {
          _id: "$course",
          count: { $sum: 1 },
        },
      },
    ]),
    Enrollment.distinct("student", {
      course: { $in: courseIds },
      status: "active",
    }),
  ]);

  const countMap = new Map(
    counts.map((row) => [toId(row._id), row.count])
  );

  const courseSummaries = courses.map((course) => ({
    courseId: toId(course),
    title: course.title,
    coverImageUrl: course.coverImageUrl || "",
    status: course.status,
    studentCount: countMap.get(toId(course)) || 0,
  }));

  return {
    totalCourses: courses.length,
    publishedCourses: courses.filter(
      (course) => course.status === "published"
    ).length,
    activeEnrollments: courseSummaries.reduce(
      (total, course) => total + course.studentCount,
      0
    ),
    uniqueStudents: uniqueStudentIds.length,
    courses: courseSummaries,
  };
};

// ============================================================
// DANH SÁCH HỌC VIÊN THEO KHÓA HỌC
// ============================================================

export const getCourseStudents = async (
  instructorId,
  courseId,
  query = {}
) => {
  const course = await verifyOwnership(instructorId, courseId);

  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(
    50,
    Math.max(1, parseInt(query.limit, 10) || 10)
  );

  const allowedStatuses = ["active", "refunded", "revoked"];
  const status = query.status || "active";

  if (!allowedStatuses.includes(status)) {
    fail("Trạng thái đăng ký không hợp lệ.", 400);
  }

  const filter = {
    course: course._id,
    status,
  };

  const [enrollments, total, lessons] = await Promise.all([
    Enrollment.find(filter)
      .populate("student", "fullName email avatarUrl")
      .sort({ enrolledAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),

    Enrollment.countDocuments(filter),

    getProgressLessons([course._id]),
  ]);
  const totalLessons = lessons.length;

  const studentIds = enrollments
    .map((row) => row.student?._id)
    .filter(Boolean);

  // Chỉ truy vấn tiến độ của học viên thuộc trang hiện tại.
  // Không lấy thông tin học viên các khóa học khác.
  const completedRows = studentIds.length && lessons.length
    ? await LessonProgress.find({ course: course._id, student: { $in: studentIds }, lesson: { $in: lessons.map((lesson) => lesson._id) }, completed: true })
      .select("student lesson videoRevision").lean()
    : [];
  const lessonMap = new Map(lessons.map((lesson) => [toId(lesson._id), lesson]));
  const completedMap = new Map();
  for (const row of completedRows) {
    if (!isCurrentVideoProgress(lessonMap.get(toId(row.lesson)), row)) continue;
    const studentId = toId(row.student);
    completedMap.set(studentId, (completedMap.get(studentId) || 0) + 1);
  }

  const students = enrollments.map((enrollment) => {
    const student = enrollment.student;
    const studentId = toId(student);
    const completedLessons = Math.min(
      totalLessons,
      completedMap.get(studentId) || 0
    );

    return {
      enrollmentId: toId(enrollment),
      studentId,
      fullName: student?.fullName || "Tài khoản không còn tồn tại",
      email: student?.email || "",
      avatarUrl: student?.avatarUrl || "",
      enrolledAt: enrollment.enrolledAt || enrollment.createdAt,
      status: enrollment.status,
      completedLessons,
      totalLessons,
      progressPercentage: progressPercentage(completedLessons, totalLessons),
    };
  });

  return {
    course: {
      _id: toId(course),
      title: course.title,
      coverImageUrl: course.coverImageUrl || "",
      status: course.status,
    },
    students,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};
