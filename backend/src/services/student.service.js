import mongoose from "mongoose";
import { User, Enrollment, LessonProgress, RefreshToken } from "../models/index.js";
import { getProgressLessons, isCurrentVideoProgress, progressPercentage } from "./learning-progress.service.js";

const createError = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const USER_FIELDS = "fullName email avatarUrl role status createdAt updatedAt";

const getPagination = (query = {}) => ({
  page: Math.max(1, parseInt(query.page, 10) || 1),
  limit: Math.min(50, Math.max(1, parseInt(query.limit, 10) || 10)),
});

const serialize = (user) => ({
  _id: user._id,
  fullName: user.fullName,
  email: user.email,
  avatarUrl: user.avatarUrl || "",
  accountStatus: user.status,
  role: user.role,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

const findStudent = async (id) => {
  if (!mongoose.isValidObjectId(id)) {
    throw createError("ID học viên không hợp lệ.");
  }

  const student = await User.findOne({ _id: id, role: "student" }).select(USER_FIELDS).lean();

  if (!student) throw createError("Không tìm thấy học viên.", 404);

  return student;
};

// DANH SÁCH HỌC VIÊN
export const getStudents = async (query = {}) => {
  const { page, limit } = getPagination(query);
  const filter = { role: "student" };

  if (query.accountStatus) {
    if (!["active", "locked"].includes(query.accountStatus)) {
      throw createError("Trạng thái tài khoản không hợp lệ.");
    }

    filter.status = query.accountStatus;
  }

  if (query.keyword !== undefined) {
    if (typeof query.keyword !== "string") {
      throw createError("Từ khóa tìm kiếm không hợp lệ.");
    }

    const keyword = query.keyword.trim();

    if (keyword.length > 254) {
      throw createError("Từ khóa tìm kiếm quá dài.");
    }

    if (keyword) {
      const regex = new RegExp(escapeRegex(keyword), "i");
      filter.$or = [{ fullName: regex }, { email: regex }];
    }
  }

  const allowedSort = ["fullName", "email", "createdAt", "updatedAt"];
  const sortBy = allowedSort.includes(query.sortBy) ? query.sortBy : "createdAt";
  const sortOrder = query.sortOrder === "asc" ? 1 : -1;

  const [users, total] = await Promise.all([
    User.find(filter).select(USER_FIELDS).sort({ [sortBy]: sortOrder, _id: 1 })
      .skip((page - 1) * limit).limit(limit).lean(),
    User.countDocuments(filter),
  ]);

  const studentIds = users.map((user) => user._id);

  const counts = studentIds.length ? await Enrollment.aggregate([
    { $match: { student: { $in: studentIds } } },
    {
      $group: {
        _id: "$student",
        totalCourses: { $sum: 1 },
        activeCourses: {
          $sum: { $cond: [{ $eq: ["$status", "active"] }, 1, 0] },
        },
      },
    },
  ]) : [];

  const countMap = new Map(counts.map((item) => [String(item._id), item]));

  const students = users.map((user) => {
    const count = countMap.get(String(user._id));

    return {
      ...serialize(user),
      totalCourses: count?.totalCourses || 0,
      activeCourses: count?.activeCourses || 0,
    };
  });

  return {
    students,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};

// THỐNG KÊ TÀI KHOẢN
export const getStudentStats = async () => {
  const [total, active, locked] = await Promise.all([
    User.countDocuments({ role: "student" }),
    User.countDocuments({ role: "student", status: "active" }),
    User.countDocuments({ role: "student", status: "locked" }),
  ]);

  return { total, active, locked };
};

// CHI TIẾT HỌC VIÊN
export const getStudentById = async (id) => {
  const student = await findStudent(id);

  const [totalCourses, activeCourses, revokedCourses, refundedCourses] = await Promise.all([
    Enrollment.countDocuments({ student: student._id }),
    Enrollment.countDocuments({ student: student._id, status: "active" }),
    Enrollment.countDocuments({ student: student._id, status: "revoked" }),
    Enrollment.countDocuments({ student: student._id, status: "refunded" }),
  ]);

  return {
    ...serialize(student),
    totalCourses,
    activeCourses,
    revokedCourses,
    refundedCourses,
  };
};

// CẬP NHẬT THÔNG TIN CÁ NHÂN
export const updateStudent = async (id, data = {}) => {
  await findStudent(id);

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw createError("Dữ liệu cập nhật không hợp lệ.");
  }

  const updates = {};

  if (data.fullName !== undefined) {
    if (typeof data.fullName !== "string" || !data.fullName.trim() || data.fullName.trim().length > 120) {
      throw createError("Họ tên phải từ 1 đến 120 ký tự.");
    }

    updates.fullName = data.fullName.trim();
  }

  if (data.email !== undefined) {
    if (typeof data.email !== "string" || data.email.trim().length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim())) {
      throw createError("Email không hợp lệ.");
    }

    updates.email = data.email.trim().toLowerCase();

    const exists = await User.exists({ email: updates.email, _id: { $ne: id } });

    if (exists) throw createError("Email đã được sử dụng.", 409);
  }

  if (data.avatarUrl !== undefined) {
    if (typeof data.avatarUrl !== "string" || data.avatarUrl.trim().length > 2048) {
      throw createError("Đường dẫn ảnh đại diện không hợp lệ.");
    }

    updates.avatarUrl = data.avatarUrl.trim();

    if (updates.avatarUrl && !/^https?:\/\//i.test(updates.avatarUrl)) {
      throw createError("URL ảnh đại diện phải bắt đầu bằng http:// hoặc https://.");
    }
  }

  try {
    if (Object.keys(updates).length > 0) {
      const result = await User.findOneAndUpdate(
        { _id: id, role: "student" },
        { $set: updates },
        { new: true, runValidators: true }
      ).select("_id");

      if (!result) throw createError("Không tìm thấy học viên.", 404);
    }

    return getStudentById(id);
  } catch (error) {
    if (error.code === 11000) {
      throw createError("Email đã được sử dụng.", 409);
    }

    throw error;
  }
};

// KHÓA / MỞ KHÓA TÀI KHOẢN
export const updateAccountStatus = async (id, status, adminId) => {
  await findStudent(id);

  if (!["active", "locked"].includes(status)) {
    throw createError("Trạng thái tài khoản không hợp lệ.");
  }

  if (String(id) === String(adminId)) {
    throw createError("Không thể tự khóa tài khoản đang đăng nhập.", 403);
  }

  const student = await User.findOneAndUpdate(
    { _id: id, role: "student" },
    { $set: { status } },
    { new: true, runValidators: true }
  ).select("_id");

  if (!student) throw createError("Không tìm thấy học viên.", 404);

  if (status === "locked") {
    await RefreshToken.updateMany(
      { userId: id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
  }

  return getStudentById(id);
};

// KHÓA HỌC ĐÃ ĐĂNG KÝ VÀ TIẾN ĐỘ HỌC TẬP
export const getStudentCourses = async (id, query = {}) => {
  const student = await findStudent(id);
  const { page, limit } = getPagination(query);
  const filter = { student: student._id };

  if (query.status && query.status !== "all") {
    if (!["active", "revoked", "refunded"].includes(query.status)) {
      throw createError("Trạng thái đăng ký không hợp lệ.");
    }

    filter.status = query.status;
  }

  const [enrollments, total] = await Promise.all([
    Enrollment.find(filter)
      .populate("course", "title coverImageUrl price status")
      .sort({ enrolledAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),

    Enrollment.countDocuments(filter),
  ]);

  const courseIds = enrollments.map((item) => item.course?._id).filter(Boolean);

  const lessons = courseIds.length ? await getProgressLessons(courseIds) : [];
  const completedRows = lessons.length ? await LessonProgress.find({ student: student._id, course: { $in: courseIds }, lesson: { $in: lessons.map((lesson) => lesson._id) }, completed: true })
    .select("course lesson videoRevision").lean() : [];
  const lessonById = new Map(lessons.map((lesson) => [String(lesson._id), lesson]));
  const lessonMap = new Map();
  const completedMap = new Map();
  for (const lesson of lessons) {
    const courseId = String(lesson.course);
    lessonMap.set(courseId, (lessonMap.get(courseId) || 0) + 1);
  }
  for (const row of completedRows) {
    const lesson = lessonById.get(String(row.lesson));
    const courseId = String(row.course);
    if (!lesson || String(lesson.course) !== courseId || !isCurrentVideoProgress(lesson, row)) continue;
    completedMap.set(courseId, (completedMap.get(courseId) || 0) + 1);
  }

  const courses = enrollments.map((item) => {
    const courseId = String(item.course?._id || "");
    const totalLessons = lessonMap.get(courseId) || 0;
    const completedLessons = Math.min(totalLessons, completedMap.get(courseId) || 0);

    return {
      enrollmentId: item._id,
      courseId: item.course?._id || null,
      title: item.course?.title || "Khóa học không còn tồn tại",
      coverImageUrl: item.course?.coverImageUrl || "",
      price: item.course?.price ?? null,
      courseStatus: item.course?.status || "",
      enrolledAt: item.enrolledAt || item.createdAt,
      status: item.status,
      totalLessons,
      completedLessons,
      progressPercentage: progressPercentage(completedLessons, totalLessons),
    };
  });

  return {
    courses,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};