import mongoose from "mongoose";
import { Course, Category, Tag, User, InstructorProfile, Section, Lesson } from "../models/index.js";

const createError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const isValidId = (value) => mongoose.isValidObjectId(value);
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const parseIdList = (value) => {
  if (!value) return [];
  const values = Array.isArray(value) ? value : String(value).split(",");
  return [...new Set(values.map((item) => String(item).trim()).filter(Boolean))];
};

const SORTS = {
  newest: { publishedAt: -1, createdAt: -1 },
  oldest: { publishedAt: 1, createdAt: 1 },
  price_asc: { price: 1, publishedAt: -1 },
  price_desc: { price: -1, publishedAt: -1 },
  title_asc: { title: 1 },
};

const getEligibleInstructorIds = async () => {
  // Chỉ lấy các tài khoản giảng viên đang hoạt động.
  const instructors = await User.find({
    role: "instructor",
    status: "active",
  })
    .select("_id")
    .lean();

  if (!instructors.length) return [];

  // Giảng viên phải có hồ sơ, không cần xét duyệt.
  const profiles = await InstructorProfile.find({
    user: {
      $in: instructors.map((item) => item._id),
    },
  })
    .select("user")
    .lean();

  return profiles.map((profile) => profile.user);
};

export const getDiscoveryFilters = async () => {
  const [categories, tags, instructorIds] = await Promise.all([
    Category.find({ isActive: true }).select("name slug description").sort({ name: 1 }).lean(),
    Tag.find({ isActive: { $ne: false } }).select("name slug").sort({ name: 1 }).lean(),
    getEligibleInstructorIds(),
  ]);

  const instructors = instructorIds.length
    ? await User.find({ _id: { $in: instructorIds } }).select("fullName avatarUrl").sort({ fullName: 1 }).lean()
    : [];

  return { categories, tags, instructors };
};

export const getPublicCourses = async (query = {}) => {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(48, Math.max(1, Number.parseInt(query.limit, 10) || 12));
  const sortBy = typeof query.sortBy === "string" ? query.sortBy : "newest";

  if (!Object.hasOwn(SORTS, sortBy)) {
    throw createError("Tiêu chí sắp xếp không hợp lệ.");
  }

  const filter = { status: "published" };
  const [activeCategories, eligibleInstructorIds] = await Promise.all([
    Category.find({ isActive: true }).distinct("_id"),
    getEligibleInstructorIds(),
  ]);
  filter.category = { $in: activeCategories };
  filter.instructor = { $in: eligibleInstructorIds };

  if (query.category) {
    if (typeof query.category !== "string" || !isValidId(query.category)) throw createError("Category ID không hợp lệ.");
    filter.category = { $in: activeCategories.filter((id) => id.toString() === query.category) };
  }

  const tagIds = parseIdList(query.tags || query.tag);
  if (tagIds.some((id) => !isValidId(id))) throw createError("Tag ID không hợp lệ.");
  if (tagIds.length) {
    const activeTagIds = await Tag.find({ _id: { $in: tagIds }, isActive: { $ne: false } }).distinct("_id");
    filter.tags = { $all: activeTagIds };
    if (activeTagIds.length !== tagIds.length) filter._id = { $in: [] };
  }

  if (query.instructor) {
    if (typeof query.instructor !== "string" || !isValidId(query.instructor)) throw createError("Instructor ID không hợp lệ.");
    filter.instructor = { $in: eligibleInstructorIds.filter((id) => id.toString() === query.instructor) };
  }

  const priceRange = {};
  const priceType = typeof query.priceType === "string" ? query.priceType : "";
  if (priceType === "free") priceRange.$eq = 0;
  if (priceType === "paid") priceRange.$gt = 0;
  if (priceType && !["free", "paid"].includes(priceType)) {
    throw createError("Loại học phí không hợp lệ.");
  }
  if (query.minPrice !== undefined && query.minPrice !== "") {
    const minPrice = Number(query.minPrice);
    if (!Number.isFinite(minPrice) || minPrice < 0) throw createError("Giá tối thiểu không hợp lệ.");
    priceRange.$gte = minPrice;
  }
  if (query.maxPrice !== undefined && query.maxPrice !== "") {
    const maxPrice = Number(query.maxPrice);
    if (!Number.isFinite(maxPrice) || maxPrice < 0) throw createError("Giá tối đa không hợp lệ.");
    priceRange.$lte = maxPrice;
  }
  if (priceRange.$gte !== undefined && priceRange.$lte !== undefined && priceRange.$gte > priceRange.$lte) {
    throw createError("Giá tối thiểu không được lớn hơn giá tối đa.");
  }
  if (priceRange.$eq === 0 && (priceRange.$gte > 0 || priceRange.$lte < 0)) {
    filter._id = { $in: [] };
    delete priceRange.$eq;
  }
  if (Object.keys(priceRange).length) filter.price = priceRange;

  const rawKeyword = typeof query.keyword === "string" ? query.keyword.trim() : "";
  if (rawKeyword) {
    const keyword = escapeRegex(rawKeyword).slice(0, 100);
    const matchingInstructors = await User.find({
      _id: { $in: eligibleInstructorIds },
      fullName: { $regex: keyword, $options: "i" },
    }).distinct("_id");
    filter.$or = [
      { title: { $regex: keyword, $options: "i" } },
      { description: { $regex: keyword, $options: "i" } },
      { instructor: { $in: matchingInstructors } },
    ];
  }

  const [courses, total] = await Promise.all([
    Course.find(filter)
      .populate("instructor", "fullName avatarUrl")
      .populate("category", "name slug")
      .populate({ path: "tags", select: "name slug", match: { isActive: { $ne: false } } })
      .sort(SORTS[sortBy])
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Course.countDocuments(filter),
  ]);

  return {
    courses,
    pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
    filters: { keyword: rawKeyword, sortBy },
  };
};

export const getPublicCourseById = async (courseId) => {
  if (!isValidId(courseId)) throw createError("Course ID không hợp lệ.");
  const eligibleInstructorIds = await getEligibleInstructorIds();
  const course = await Course.findOne({
    _id: courseId,
    status: "published",
    instructor: { $in: eligibleInstructorIds },
  })
    .populate("instructor", "fullName avatarUrl")
    .populate({ path: "category", select: "name slug description", match: { isActive: true } })
    .populate({ path: "tags", select: "name slug", match: { isActive: { $ne: false } } })
    .lean();

  if (!course || !course.category || !course.instructor) {
    throw createError("Không tìm thấy khóa học.", 404);
  }
  return course;
};

const getPreviewCourse = async (courseId) => {
  const course = await getPublicCourseById(courseId);
  if (course.moderationStatus !== "approved") throw createError("Khóa học chưa được duyệt để xem thử.", 404);
  return course;
};

// The public curriculum contains titles and durations, never playback or resource URLs.
export const getPublicCurriculum = async (courseId) => {
  const course = await getPreviewCourse(courseId);
  const [sections, lessons] = await Promise.all([
    Section.find({ course: course._id }).select("_id title order").sort({ order: 1, _id: 1 }).lean(),
    Lesson.find({ course: course._id, moderationStatus: "approved" })
      .select("_id section title order durationSeconds isPreview").sort({ order: 1, _id: 1 }).lean(),
  ]);
  const bySection = new Map();
  for (const lesson of lessons) {
    const key = String(lesson.section);
    const items = bySection.get(key) || [];
    items.push({ _id: lesson._id, title: lesson.title, durationSeconds: lesson.durationSeconds, isPreview: lesson.isPreview === true });
    bySection.set(key, items);
  }
  return sections.map((section) => ({ _id: section._id, title: section.title, lessons: bySection.get(String(section._id)) || [] }));
};

export const getPublicLessonPreview = async (courseId, sectionId, lessonId) => {
  if (!isValidId(sectionId) || !isValidId(lessonId)) throw createError("ID chương hoặc bài học không hợp lệ.");
  const course = await getPreviewCourse(courseId);
  const section = await Section.findOne({ _id: sectionId, course: course._id }).select("_id title").lean();
  if (!section) throw createError("Không tìm thấy chương.", 404);
  const lesson = await Lesson.findOne({ _id: lessonId, course: course._id, section: section._id, isPreview: true, moderationStatus: "approved" })
    .select("_id title videoUrl videoProvider durationSeconds content resources.name resources.type resources.url resources.sizeBytes").lean();
  if (!lesson) throw createError("Bài học không được mở để xem thử.", 404);
  return {
    course: { _id: course._id, title: course.title },
    section: { _id: section._id, title: section.title },
    lesson: {
      _id: lesson._id, title: lesson.title, videoUrl: lesson.videoUrl, videoProvider: lesson.videoProvider,
      durationSeconds: lesson.durationSeconds, content: lesson.content,
      resources: (lesson.resources || []).map(({ name, type, url, sizeBytes }) => ({ name, type, url, sizeBytes })),
    },
  };
};
