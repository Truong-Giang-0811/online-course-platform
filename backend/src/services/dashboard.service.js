import { User, Course, Order, Enrollment } from "../models/index.js";

const TIMEZONE = "Asia/Ho_Chi_Minh";
const OFFSET = 7 * 60 * 60 * 1000;

const getPeriod = (range) => {
  const now = new Date();
  const local = new Date(now.getTime() + OFFSET);

  const year = local.getUTCFullYear();
  const month = local.getUTCMonth();
  const day = local.getUTCDate();

  const monthly = range === "12months";
  const count = monthly ? 12 : range === "7days" ? 7 : 30;

  const buckets = Array.from({ length: count }, (_, index) => {
    const offset = count - 1 - index;

    const date = monthly
      ? new Date(Date.UTC(year, month - offset, 1))
      : new Date(Date.UTC(year, month, day - offset));

    const key = date.toISOString().slice(0, monthly ? 7 : 10);

    return {
      key,
      label: monthly
        ? `${date.getUTCMonth() + 1}/${String(date.getUTCFullYear()).slice(-2)}`
        : `${String(date.getUTCDate()).padStart(2, "0")}/${String(date.getUTCMonth() + 1).padStart(2, "0")}`,
      start: new Date(date.getTime() - OFFSET),
    };
  });

  return {
    start: buckets[0].start,
    end: now,
    format: monthly ? "%Y-%m" : "%Y-%m-%d",
    buckets,
  };
};

export const getAdminDashboard = async (query = {}) => {
  const range = query.range || "30days";

  if (!["7days", "30days", "12months"].includes(range)) {
    throw Object.assign(new Error("Khoảng thời gian không hợp lệ."), { statusCode: 400 });
  }

  const { start, end, format, buckets } = getPeriod(range);

  const dateGroup = (field) => ({
    $dateToString: { format, date: field, timezone: TIMEZONE },
  });

  const [
    studentTotal,
    instructorTotal,
    courseStatuses,
    revenueTotal,
    revenueRows,
    enrollmentRows,
    topCourses,
  ] = await Promise.all([

    // Tổng số học viên
    User.countDocuments({ role: "student" }),

    // Tổng số giảng viên
    User.countDocuments({ role: "instructor" }),

    // Phân bố trạng thái khóa học
    Course.aggregate([
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),

    // Tổng doanh thu đã thanh toán
    Order.aggregate([
      { $match: { status: "paid" } },
      { $group: { _id: null, total: { $sum: "$totalAmount" } } },
    ]),

    // Doanh thu theo thời gian thanh toán
    Order.aggregate([
      { $match: { status: "paid", paidAt: { $gte: start, $lte: end } } },
      {
        $group: {
          _id: dateGroup("$paidAt"),
          revenue: { $sum: "$totalAmount" },
          orders: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),

    // Lượt đăng ký theo thời gian
    Enrollment.aggregate([
      { $match: { enrolledAt: { $gte: start, $lte: end } } },
      {
        $group: {
          _id: dateGroup("$enrolledAt"),
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),

    // Top 5 khóa học theo lượt đăng ký trong kỳ
    Enrollment.aggregate([
      { $match: { enrolledAt: { $gte: start, $lte: end } } },
      { $group: { _id: "$course", enrollments: { $sum: 1 } } },
      {
        $lookup: {
          from: Course.collection.name,
          localField: "_id",
          foreignField: "_id",
          as: "courseInfo",
        },
      },
      { $unwind: "$courseInfo" },
      { $sort: { enrollments: -1, _id: 1 } },
      { $limit: 5 },
      {
        $project: {
          _id: 0,
          courseId: "$_id",
          title: "$courseInfo.title",
          enrollments: 1,
        },
      },
    ]),
  ]);

  const revenueMap = new Map(revenueRows.map((item) => [item._id, item]));
  const enrollmentMap = new Map(enrollmentRows.map((item) => [item._id, item.count]));
  const courseMap = new Map(courseStatuses.map((item) => [item._id, item.count]));

  const timeline = buckets.map(({ key, label }) => ({
    key,
    label,
    revenue: revenueMap.get(key)?.revenue || 0,
    orders: revenueMap.get(key)?.orders || 0,
    enrollments: enrollmentMap.get(key) || 0,
  }));

  return {
    range,

    overview: {
      students: studentTotal,
      instructors: instructorTotal,
      courses: courseStatuses.reduce((sum, item) => sum + item.count, 0),
      revenue: revenueTotal[0]?.total || 0,
    },

    periodSummary: {
      revenue: timeline.reduce((sum, item) => sum + item.revenue, 0),
      paidOrders: timeline.reduce((sum, item) => sum + item.orders, 0),
      enrollments: timeline.reduce((sum, item) => sum + item.enrollments, 0),
    },

    timeline,

    courseStatuses: [
      { name: "Đã xuất bản", status: "published", value: courseMap.get("published") || 0 },
      { name: "Chờ duyệt", status: "pending", value: courseMap.get("pending") || 0 },
      { name: "Bản nháp", status: "draft", value: courseMap.get("draft") || 0 },
      { name: "Bị từ chối", status: "rejected", value: courseMap.get("rejected") || 0 },
    ],

    topCourses,
  };
};