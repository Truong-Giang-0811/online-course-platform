import mongoose from "mongoose";
import { Course, Enrollment, Order, User, Category, InstructorProfile } from "../models/index.js";

const fail = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  throw error;
};

const validId = (id, label = "ID") => {
  if (!mongoose.isValidObjectId(id)) fail(`${label} không hợp lệ.`);
};

const pageOptions = (query = {}) => {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 10));
  return { page, limit, skip: (page - 1) * limit };
};

const enrollmentView = (enrollment) => enrollment;

export const enrollInFreeCourse = async (studentId, courseId) => {
  validId(studentId, "studentId");
  validId(courseId, "courseId");

  const course = await Course.findById(courseId).select("_id title price status instructor category").lean();
  if (!course) fail("Không tìm thấy khóa học.", 404);
  if (course.status !== "published") fail("Khóa học hiện không được mở đăng ký.", 409);
  const [
    categoryIsActive,
    instructorIsActive,
    instructorHasProfile,
  ] = await Promise.all([
    Category.exists({
      _id: course.category,
      isActive: true,
    }),

    User.exists({
      _id: course.instructor,
      role: "instructor",
      status: "active",
    }),

    InstructorProfile.exists({
      user: course.instructor,
    }),
  ]);

  if (
    !categoryIsActive ||
    !instructorIsActive ||
    !instructorHasProfile
  ) {
    fail(
      "Khóa học hiện không đủ điều kiện để đăng ký.",
      409
    );
  }
  if (Number(course.price) > 0) {
    fail("Khóa học có phí. Vui lòng mua khóa học qua giỏ hàng và thanh toán.", 409);
  }

  const existing = await Enrollment.findOne({ student: studentId, course: courseId });
  if (existing) {
    if (existing.status === "active") fail("Bạn đã đăng ký khóa học này rồi.", 409);
    if (existing.status === "refunded") fail("Đăng ký này đã được hoàn tiền và không thể tự kích hoạt lại.", 403);
    fail("Quyền học của bạn đã bị thu hồi. Vui lòng liên hệ quản trị viên.", 403);
  }

  try {
    const enrollment = await Enrollment.create({ student: studentId, course: courseId, status: "active" });
    return Enrollment.findById(enrollment._id)
      .populate({
        path: "course",
        select: "title slug price coverImageUrl instructor",
        populate: { path: "instructor", select: "fullName avatarUrl" },
      })
      .lean();
  } catch (error) {
    if (error?.code === 11000) fail("Bạn đã đăng ký khóa học này rồi.", 409);
    throw error;
  }
};

export const checkCourseEnrollment = async (studentId, courseId) => {
  validId(studentId, "studentId");
  validId(courseId, "courseId");
  const course = await Course.findById(courseId).select("_id title price status").lean();
  if (!course) fail("Không tìm thấy khóa học.", 404);
  const enrollment = await Enrollment.findOne({ student: studentId, course: courseId }).lean();
  if (course.status !== "published" && enrollment?.status !== "active") {
    fail("Không tìm thấy khóa học công khai.", 404);
  }
  return {
    enrolled: Boolean(enrollment),
    canAccess: enrollment?.status === "active" && !["pending", "rejected"].includes(course.status),
    status: enrollment?.status || null,
    enrollmentId: enrollment?._id || null,
    coursePrice: course.price,
    courseStatus: course.status,
  };
};

export const getMyEnrollments = async (studentId, query = {}) => {
  const { page, limit, skip } = pageOptions(query);
  const filter = { student: studentId };
  if (["active", "refunded", "revoked"].includes(query.status)) filter.status = query.status;
  const [items, total] = await Promise.all([
    Enrollment.find(filter)
      .sort({ enrolledAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .populate({
        path: "course",
        select: "title slug price coverImageUrl status instructor category",
        populate: [
          { path: "instructor", select: "fullName avatarUrl" },
          { path: "category", select: "name slug" },
        ],
      })
      .lean(),
    Enrollment.countDocuments(filter),
  ]);
  return {
    enrollments: items.map(enrollmentView),
    pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
  };
};

export const getEnrollmentById = async (enrollmentId, user) => {
  validId(enrollmentId, "enrollmentId");
  const enrollment = await Enrollment.findById(enrollmentId)
    .populate("student", "fullName email avatarUrl")
    .populate({ path: "course", select: "title slug price coverImageUrl instructor" })
    .lean();
  if (!enrollment) fail("Không tìm thấy lượt đăng ký.", 404);
  const studentId = enrollment.student?._id?.toString();
  if (user.role !== "admin" && studentId !== user.id) fail("Bạn không có quyền xem lượt đăng ký này.", 403);
  return enrollment;
};

export const getEnrollments = async (query = {}) => {
  const { page, limit, skip } = pageOptions(query);
  const match = {};
  if (["active", "refunded", "revoked"].includes(query.status)) match.status = query.status;
  const keyword = String(query.keyword || "").trim();
  const pipeline = [
    { $match: match },
    { $lookup: { from: "users", localField: "student", foreignField: "_id", as: "studentInfo" } },
    { $unwind: "$studentInfo" },
    { $lookup: { from: "courses", localField: "course", foreignField: "_id", as: "courseInfo" } },
    { $unwind: "$courseInfo" },
  ];
  if (keyword) {
    const regex = new RegExp(keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    pipeline.push({ $match: { $or: [
      { "studentInfo.fullName": regex },
      { "studentInfo.email": regex },
      { "courseInfo.title": regex },
    ] } });
  }
  const [result] = await Enrollment.aggregate([
    ...pipeline,
    { $facet: {
      items: [
        { $sort: { enrolledAt: -1, _id: -1 } },
        { $skip: skip },
        { $limit: limit },
        { $project: {
          student: { _id: "$studentInfo._id", fullName: "$studentInfo.fullName", email: "$studentInfo.email", avatarUrl: "$studentInfo.avatarUrl" },
          course: { _id: "$courseInfo._id", title: "$courseInfo.title", price: "$courseInfo.price", coverImageUrl: "$courseInfo.coverImageUrl" },
          order: 1, enrolledAt: 1, status: 1, createdAt: 1, updatedAt: 1,
        } },
      ],
      total: [{ $count: "value" }],
    } },
  ]);
  const total = result?.total?.[0]?.value || 0;
  return {
    enrollments: result?.items || [],
    pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
  };
};

export const updateEnrollmentStatus = async (enrollmentId, status) => {
  validId(enrollmentId, "enrollmentId");
  if (!["active", "revoked"].includes(status)) {
    fail("Admin chỉ được kích hoạt hoặc thu hồi quyền học. Trạng thái refunded được xử lý trong quy trình hoàn tiền.");
  }
  const enrollment = await Enrollment.findById(enrollmentId);
  if (!enrollment) fail("Không tìm thấy lượt đăng ký.", 404);
  if (enrollment.status === "refunded") {
    fail("Enrollment đã hoàn tiền; trạng thái này chỉ được xử lý bởi quy trình Payment.", 409);
  }
  enrollment.status = status;
  await enrollment.save();
  return Enrollment.findById(enrollment._id)
    .populate("student", "fullName email avatarUrl")
    .populate("course", "title price coverImageUrl")
    .lean();
};

// Hook nghiệp vụ dành cho Phase 11: chỉ cấp quyền khi Order đã được xác nhận paid.
// Hàm idempotent: gọi lại cùng một order không tạo Enrollment trùng.
export const grantEnrollmentsForPaidOrder = async (orderId) => {
  validId(orderId, "orderId");
  const order = await Order.findById(orderId).lean();
  if (!order) fail("Không tìm thấy đơn hàng.", 404);
  if (order.status !== "paid" || !order.paidAt) fail("Chỉ đơn hàng đã thanh toán thành công mới được cấp quyền học.", 409);

  const granted = [];
  for (const item of order.items || []) {
    const existing = await Enrollment.findOne({ student: order.user, course: item.course });
    if (existing) {
      if (existing.status !== "active") {
        fail(`Enrollment của khóa học ${item.course} đang ở trạng thái ${existing.status}; cần xử lý thủ công trước khi cấp lại quyền.`, 409);
      }
      granted.push(existing);
      continue;
    }
    try {
      const enrollment = await Enrollment.create({
        student: order.user,
        course: item.course,
        order: order._id,
        status: "active",
      });
      granted.push(enrollment);
    } catch (error) {
      if (error?.code !== 11000) throw error;
      const raced = await Enrollment.findOne({ student: order.user, course: item.course });
      if (!raced || raced.status !== "active") throw error;
      granted.push(raced);
    }
  }
  return granted;
};

export const getEnrollmentStats = async () => {
  const [total, active, revoked, refunded] = await Promise.all([
    Enrollment.countDocuments(),
    Enrollment.countDocuments({ status: "active" }),
    Enrollment.countDocuments({ status: "revoked" }),
    Enrollment.countDocuments({ status: "refunded" }),
  ]);
  return { total, active, revoked, refunded };
};


// Hook dành cho Phase 11: thu hồi quyền các khóa học thuộc đơn hàng đã hoàn tiền.
export const revokeEnrollmentsForRefundedOrder = async (orderId) => {
  validId(orderId, "orderId");
  const order = await Order.findById(orderId).lean();
  if (!order) fail("Không tìm thấy đơn hàng.", 404);
  if (order.status !== "refunded") fail("Chỉ đơn hàng đã hoàn tiền mới được thu hồi Enrollment.", 409);
  const courseIds = (order.items || []).map((item) => item.course);
  if (!courseIds.length) return { modifiedCount: 0 };
  return Enrollment.updateMany(
    { student: order.user, order: order._id, course: { $in: courseIds }, status: { $ne: "refunded" } },
    { $set: { status: "refunded" } }
  );
};
