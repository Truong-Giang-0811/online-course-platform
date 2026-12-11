
import mongoose from "mongoose";
import {
  User,
  InstructorProfile,
  RefreshToken,
} from "../models/index.js";

import {
  hashPassword,
  comparePassword,
} from "../utils/password.js";

const createError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const EXPERIENCE_OPTIONS = [
  "",
  "Dưới 1 năm",
  "1 - 3 năm",
  "3 - 5 năm",
  "Trên 5 năm",
];

const toPublicUser = (user) => ({
  id: user._id,
  fullName: user.fullName,
  email: user.email,
  avatarUrl: user.avatarUrl || "",
  role: user.role,
  status: user.status,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

const toPublicInstructorProfile = (profile) => {
  if (!profile) return null;

  return {
    id: profile._id,
    phone: profile.phone || "",
    expertise: profile.expertise || [],
    experienceYears: profile.experienceYears ?? 0,
    experienceLabel: profile.experienceLabel || "",
    biography: profile.biography || "",
    proposedCourse: profile.proposedCourse || "",
    portfolioUrl: profile.portfolioUrl || "",
    createdAt: profile.createdAt,
    updatedAt: profile.updatedAt,
  };
};

const validateUrl = (value, label) => {
  if (typeof value !== "string" || value.length > 2048) {
    throw createError(`${label} không hợp lệ.`);
  }

  const normalized = value.trim();
  if (!normalized) return "";

  try {
    const url = new URL(normalized);
    if (!["http:", "https:"].includes(url.protocol)) {
      throw new Error("Invalid protocol");
    }
    return normalized;
  } catch {
    throw createError(
      `${label} phải là URL bắt đầu bằng http:// hoặc https://.`
    );
  }
};

const getActiveUser = async (userId) => {
  if (!mongoose.isValidObjectId(userId)) {
    throw createError("Tài khoản không hợp lệ.", 401);
  }

  const user = await User.findOne({
    _id: userId,
    status: "active",
  });

  if (!user) {
    throw createError(
      "Tài khoản không tồn tại hoặc đã bị khóa.",
      401
    );
  }

  return user;
};

const getInstructorProfile = async (userId) => {
  const profile = await InstructorProfile.findOne({
    user: userId,
  });

  if (!profile) {
    throw createError(
      "Không tìm thấy hồ sơ giảng viên.",
      404
    );
  }

  return profile;
};

// ============================================================
// GET MY PROFILE
// ============================================================

export const getMyProfile = async (userId) => {
  const user = await getActiveUser(userId);

  let instructorProfile = null;

  if (user.role === "instructor") {
    const profile = await InstructorProfile.findOne({
      user: user._id,
    }).lean();

    instructorProfile = toPublicInstructorProfile(profile);
  }

  return {
    user: toPublicUser(user),
    instructorProfile,
  };
};

// ============================================================
// UPDATE MY PROFILE
// ============================================================

export const updateMyProfile = async (userId, data) => {
  if (
    !data ||
    typeof data !== "object" ||
    Array.isArray(data)
  ) {
    throw createError("Dữ liệu cập nhật không hợp lệ.");
  }

  const user = await getActiveUser(userId);

  const allowedCommonFields = [
    "fullName",
    "avatarUrl",
  ];

  const allowedInstructorFields = [
    "phone",
    "expertise",
    "experienceYears",
    "experienceLabel",
    "biography",
    "proposedCourse",
    "portfolioUrl",
  ];

  const allowedFields =
    user.role === "instructor"
      ? [...allowedCommonFields, ...allowedInstructorFields]
      : allowedCommonFields;

  for (const field of Object.keys(data)) {
    if (!allowedFields.includes(field)) {
      throw createError(
        `Bạn không được phép cập nhật trường "${field}".`
      );
    }
  }

  const userUpdates = {};
  const instructorUpdates = {};

  // Họ tên
  if (data.fullName !== undefined) {
    if (typeof data.fullName !== "string") {
      throw createError("Họ tên không hợp lệ.");
    }

    const fullName = data.fullName.trim();

    if (fullName.length < 2 || fullName.length > 120) {
      throw createError(
        "Họ tên phải có từ 2 đến 120 ký tự."
      );
    }

    userUpdates.fullName = fullName;
  }

  // Ảnh đại diện
  if (data.avatarUrl !== undefined) {
    userUpdates.avatarUrl = validateUrl(
      data.avatarUrl,
      "URL ảnh đại diện"
    );
  }

  // Các thông tin chỉ dành cho giảng viên
  if (user.role === "instructor") {
    if (data.phone !== undefined) {
      if (typeof data.phone !== "string") {
        throw createError("Số điện thoại không hợp lệ.");
      }

      const phone = data.phone.replace(/[\s.-]/g, "");

      if (phone && !/^\+?[0-9]{9,15}$/.test(phone)) {
        throw createError(
          "Số điện thoại phải có từ 9 đến 15 chữ số."
        );
      }

      instructorUpdates.phone = phone;
    }

    if (data.expertise !== undefined) {
      if (
        !Array.isArray(data.expertise) ||
        data.expertise.some(
          (item) => typeof item !== "string"
        )
      ) {
        throw createError(
          "Chuyên môn phải là một mảng chuỗi."
        );
      }

      instructorUpdates.expertise = [
        ...new Set(
          data.expertise
            .map((item) => item.trim())
            .filter(Boolean)
        ),
      ];
    }

    if (data.experienceYears !== undefined) {
      const years = Number(data.experienceYears);

      if (
        data.experienceYears === "" ||
        data.experienceYears === null ||
        !Number.isInteger(years) ||
        years < 0 ||
        years > 80
      ) {
        throw createError(
          "Số năm kinh nghiệm phải từ 0 đến 80."
        );
      }

      instructorUpdates.experienceYears = years;
    }

    if (data.experienceLabel !== undefined) {
      if (
        typeof data.experienceLabel !== "string" ||
        !EXPERIENCE_OPTIONS.includes(
          data.experienceLabel.trim()
        )
      ) {
        throw createError(
          "Mức kinh nghiệm không hợp lệ."
        );
      }

      instructorUpdates.experienceLabel =
        data.experienceLabel.trim();
    }

    if (data.biography !== undefined) {
      if (
        typeof data.biography !== "string" ||
        data.biography.trim().length > 5000
      ) {
        throw createError(
          "Giới thiệu bản thân không được vượt quá 5000 ký tự."
        );
      }

      instructorUpdates.biography = data.biography.trim();
    }

    if (data.proposedCourse !== undefined) {
      if (
        typeof data.proposedCourse !== "string" ||
        data.proposedCourse.trim().length > 180
      ) {
        throw createError(
          "Tên khóa học dự kiến không được vượt quá 180 ký tự."
        );
      }

      instructorUpdates.proposedCourse =
        data.proposedCourse.trim();
    }

    if (data.portfolioUrl !== undefined) {
      instructorUpdates.portfolioUrl = validateUrl(
        data.portfolioUrl,
        "Portfolio URL"
      );
    }
  }

  // Kiểm tra hồ sơ trước khi thực hiện cập nhật.
  let profile = null;

  if (
    user.role === "instructor" &&
    Object.keys(instructorUpdates).length > 0
  ) {
    profile = await getInstructorProfile(user._id);
  }

  // Lưu thông tin User.
  if (Object.keys(userUpdates).length > 0) {
    Object.assign(user, userUpdates);
    await user.save();
  }

  // Lưu thông tin InstructorProfile.
  if (profile) {
    Object.assign(profile, instructorUpdates);
    await profile.save();
  }

  return getMyProfile(user._id);
};

// ============================================================
// CHANGE PASSWORD
// ============================================================

export const changeMyPassword = async (
  userId,
  data
) => {
  const {
    currentPassword,
    newPassword,
  } = data ?? {};

  if (
    typeof currentPassword !== "string" ||
    typeof newPassword !== "string"
  ) {
    throw createError(
      "Vui lòng cung cấp mật khẩu hiện tại và mật khẩu mới."
    );
  }

  if (
    newPassword.length < 8 ||
    newPassword.length > 72
  ) {
    throw createError(
      "Mật khẩu mới phải có từ 8 đến 72 ký tự."
    );
  }

  if (currentPassword === newPassword) {
    throw createError(
      "Mật khẩu mới phải khác mật khẩu hiện tại."
    );
  }

  const user = await User.findOne({
    _id: userId,
    status: "active",
  }).select("+passwordHash");

  if (!user) {
    throw createError(
      "Tài khoản không tồn tại hoặc đã bị khóa.",
      401
    );
  }

  const passwordMatches = await comparePassword(
    currentPassword,
    user.passwordHash
  );

  if (!passwordMatches) {
    throw createError(
      "Mật khẩu hiện tại không chính xác.",
      400
    );
  }

  user.passwordHash = await hashPassword(newPassword);
  await user.save();

  // Thu hồi tất cả refresh token sau khi đổi mật khẩu.
  await RefreshToken.updateMany(
    {
      userId: user._id,
      revokedAt: null,
    },
    {
      $set: {
        revokedAt: new Date(),
      },
    }
  );

  return {
    passwordChanged: true,
    requiresLogin: true,
  };
};
