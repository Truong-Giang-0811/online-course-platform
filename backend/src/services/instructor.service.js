import mongoose from "mongoose";
import { InstructorProfile, RefreshToken, User } from "../models/index.js";

const createError = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const validId = (id) => mongoose.isValidObjectId(id);
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const serialize = (user, profile) => ({
  _id: user._id,
  fullName: user.fullName,
  email: user.email,
  avatarUrl: user.avatarUrl || "",
  role: user.role,
  accountStatus: user.status,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
  profile: profile ? {
    _id: profile._id,
    expertise: profile.expertise || [],
    experienceYears: profile.experienceYears || 0,
    biography: profile.biography || "",
    portfolioUrl: profile.portfolioUrl || "",
    applicationStatus: profile.applicationStatus || "pending",
    applicationNote: profile.applicationNote || "",
    reviewedBy: profile.reviewedBy || null,
    reviewedAt: profile.reviewedAt || null,
    createdAt: profile.createdAt,
    updatedAt: profile.updatedAt,
  } : null,
});

const validateProfilePayload = (data = {}) => {
  const result = {};
  if (data.expertise !== undefined) {
    if (!Array.isArray(data.expertise) || data.expertise.some((item) => typeof item !== "string")) {
      throw createError("expertise phải là mảng chuỗi.");
    }
    result.expertise = [...new Set(data.expertise.map((item) => item.trim()).filter(Boolean))];
  }
  if (data.experienceYears !== undefined) {
    const years = Number(data.experienceYears);
    if (!Number.isInteger(years) || years < 0 || years > 80) throw createError("Số năm kinh nghiệm phải từ 0 đến 80.");
    result.experienceYears = years;
  }
  if (data.biography !== undefined) {
    if (typeof data.biography !== "string" || data.biography.length > 5000) throw createError("Biography không hợp lệ hoặc vượt quá 5000 ký tự.");
    result.biography = data.biography.trim();
  }
  if (data.portfolioUrl !== undefined) {
    if (typeof data.portfolioUrl !== "string" || data.portfolioUrl.length > 2048) throw createError("Portfolio URL không hợp lệ.");
    const value = data.portfolioUrl.trim();
    if (value && !/^https?:\/\//i.test(value)) throw createError("Portfolio URL phải bắt đầu bằng http:// hoặc https://.");
    result.portfolioUrl = value;
  }
  return result;
};

const getProfile = async (userId) => {
  let profile = await InstructorProfile.findOne({ user: userId });
  if (!profile) profile = await InstructorProfile.create({ user: userId });
  return profile;
};

export const getInstructors = async (query = {}) => {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 10));
  const filter = { role: "instructor" };
  if (query.accountStatus) {
    if (!["active", "locked"].includes(query.accountStatus)) throw createError("accountStatus không hợp lệ.");
    filter.status = query.accountStatus;
  }
  if (query.keyword !== undefined) {
    if (typeof query.keyword !== "string") throw createError("Từ khóa phải là chuỗi.");
    if (query.keyword.trim()) {
      const regex = new RegExp(escapeRegex(query.keyword.trim()), "i");
      filter.$or = [{ fullName: regex }, { email: regex }];
    }
  }
  const allowedSort = ["fullName", "email", "createdAt", "updatedAt"];
  const sortBy = allowedSort.includes(query.sortBy) ? query.sortBy : "createdAt";
  const sortOrder = query.sortOrder === "asc" ? 1 : -1;
  if (query.applicationStatus && !["pending", "approved", "rejected"].includes(query.applicationStatus)) {
    throw createError("applicationStatus không hợp lệ.");
  }

  const pipeline = [
    { $match: filter },
    { $lookup: { from: InstructorProfile.collection.name, localField: "_id", foreignField: "user", as: "instructorProfile" } },
    { $unwind: { path: "$instructorProfile", preserveNullAndEmptyArrays: true } },
    { $addFields: { resolvedApplicationStatus: { $ifNull: ["$instructorProfile.applicationStatus", "pending"] } } },
  ];
  if (query.applicationStatus) pipeline.push({ $match: { resolvedApplicationStatus: query.applicationStatus } });
  pipeline.push(
    { $sort: { [sortBy]: sortOrder, _id: 1 } },
    { $facet: {
      data: [
        { $skip: (page - 1) * limit },
        { $limit: limit },
        { $project: { fullName: 1, email: 1, avatarUrl: 1, role: 1, status: 1, createdAt: 1, updatedAt: 1, profile: "$instructorProfile" } },
      ],
      metadata: [{ $count: "total" }],
    } },
  );
  const [result] = await User.aggregate(pipeline);
  const total = result?.metadata?.[0]?.total || 0;
  const instructors = (result?.data || []).map((item) => ({
    _id: item._id,
    fullName: item.fullName,
    email: item.email,
    avatarUrl: item.avatarUrl || "",
    role: item.role,
    accountStatus: item.status,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
    profile: item.profile ? {
      _id: item.profile._id,
      expertise: item.profile.expertise || [],
      experienceYears: item.profile.experienceYears || 0,
      biography: item.profile.biography || "",
      portfolioUrl: item.profile.portfolioUrl || "",
      applicationStatus: item.profile.applicationStatus || "pending",
      applicationNote: item.profile.applicationNote || "",
      reviewedBy: item.profile.reviewedBy || null,
      reviewedAt: item.profile.reviewedAt || null,
      createdAt: item.profile.createdAt,
      updatedAt: item.profile.updatedAt,
    } : null,
  }));
  return { instructors, pagination: { total, page, limit, totalPages: Math.ceil(total / limit) } };
};

export const getInstructorById = async (id) => {
  if (!validId(id)) throw createError("Instructor ID không hợp lệ.");
  const user = await User.findOne({ _id: id, role: "instructor" }).select("fullName email avatarUrl role status createdAt updatedAt").lean();
  if (!user) throw createError("Không tìm thấy giảng viên.", 404);
  const profile = await getProfile(user._id);
  return serialize(user, profile.toObject());
};

export const updateInstructor = async (id, data = {}) => {
  if (!validId(id)) throw createError("Instructor ID không hợp lệ.");
  if (!data || typeof data !== "object" || Array.isArray(data)) throw createError("Dữ liệu cập nhật không hợp lệ.");
  const user = await User.findOne({ _id: id, role: "instructor" });
  if (!user) throw createError("Không tìm thấy giảng viên.", 404);
  const userUpdates = {};
  if (data.fullName !== undefined) {
    if (typeof data.fullName !== "string" || !data.fullName.trim() || data.fullName.trim().length > 120) throw createError("Họ tên phải từ 1 đến 120 ký tự.");
    userUpdates.fullName = data.fullName.trim();
  }
  if (data.email !== undefined) {
    if (typeof data.email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim())) throw createError("Email không hợp lệ.");
    userUpdates.email = data.email.trim().toLowerCase();
    const exists = await User.exists({ email: userUpdates.email, _id: { $ne: id } });
    if (exists) throw createError("Email đã được sử dụng.", 409);
  }
  if (data.avatarUrl !== undefined) {
    if (typeof data.avatarUrl !== "string" || data.avatarUrl.length > 2048) throw createError("Avatar URL không hợp lệ.");
    userUpdates.avatarUrl = data.avatarUrl.trim();
  }
  const profileUpdates = validateProfilePayload(data);
  try {
    if (Object.keys(userUpdates).length) Object.assign(user, userUpdates);
    if (Object.keys(userUpdates).length) await user.save();
    const profile = await getProfile(id);
    if (Object.keys(profileUpdates).length) {
      Object.assign(profile, profileUpdates);
      await profile.save();
    }
    return serialize(user.toObject(), profile.toObject());
  } catch (error) {
    if (error?.code === 11000) throw createError("Email đã được sử dụng.", 409);
    throw error;
  }
};

export const updateApplicationStatus = async (id, { applicationStatus, applicationNote = "" } = {}, adminId) => {
  if (!validId(id)) throw createError("Instructor ID không hợp lệ.");
  if (!["pending", "approved", "rejected"].includes(applicationStatus)) throw createError("Trạng thái hồ sơ không hợp lệ.");
  if (typeof applicationNote !== "string" || applicationNote.length > 2000) throw createError("Ghi chú không hợp lệ hoặc vượt quá 2000 ký tự.");
  const user = await User.findOne({ _id: id, role: "instructor" }).select("_id");
  if (!user) throw createError("Không tìm thấy giảng viên.", 404);
  const profile = await getProfile(id);
  profile.applicationStatus = applicationStatus;
  profile.applicationNote = applicationNote.trim();
  profile.reviewedBy = adminId;
  profile.reviewedAt = new Date();
  await profile.save();
  return serialize(await User.findById(id).select("fullName email avatarUrl role status createdAt updatedAt").lean(), profile.toObject());
};

export const updateAccountStatus = async (id, status, adminId) => {
  if (!validId(id)) throw createError("Instructor ID không hợp lệ.");
  if (!["active", "locked"].includes(status)) throw createError("Trạng thái tài khoản không hợp lệ.");
  if (String(id) === String(adminId)) throw createError("Không thể tự khóa tài khoản đang đăng nhập.", 403);
  const user = await User.findOneAndUpdate({ _id: id, role: "instructor" }, { $set: { status } }, { new: true, runValidators: true }).select("fullName email avatarUrl role status createdAt updatedAt").lean();
  if (!user) throw createError("Không tìm thấy giảng viên.", 404);
  if (status === "locked") await RefreshToken.updateMany({ userId: id, revokedAt: null }, { $set: { revokedAt: new Date() } });
  const profile = await InstructorProfile.findOne({ user: id }).lean();
  return serialize(user, profile);
};

export const getInstructorStats = async () => {
  const [total, active, locked, profileCounts] = await Promise.all([
    User.countDocuments({ role: "instructor" }),
    User.countDocuments({ role: "instructor", status: "active" }),
    User.countDocuments({ role: "instructor", status: "locked" }),
    InstructorProfile.aggregate([
      { $group: { _id: "$applicationStatus", count: { $sum: 1 } } },
    ]),
  ]);
  const counts = Object.fromEntries(profileCounts.map((item) => [item._id, item.count]));
  const profiled = (counts.pending || 0) + (counts.approved || 0) + (counts.rejected || 0);
  return {
    total,
    active,
    locked,
    approved: counts.approved || 0,
    pending: (counts.pending || 0) + Math.max(0, total - profiled),
    rejected: counts.rejected || 0,
  };
};
