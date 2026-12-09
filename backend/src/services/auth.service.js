
import User from "../models/user.model.js";
import InstructorProfile from "../models/instructor-profile.model.js";
import RefreshToken from "../models/refresh-token.model.js";

import {
  hashPassword,
  comparePassword,
} from "../utils/password.js";

import { signAccessToken } from "../utils/jwt.js";

import {
  generateRefreshToken,
  hashRefreshToken,
  generateTokenFamilyId,
  getRefreshTokenExpiry,
} from "../utils/refresh-token.js";

// ============================================================
// HELPER FUNCTIONS
// ============================================================

const normalizeEmail = (email) =>
  email.trim().toLowerCase();

const createHttpError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const toPublicUser = (user) => ({
  id: user._id,
  fullName: user.fullName,
  email: user.email,
  avatarUrl: user.avatarUrl,
  role: user.role,
  status: user.status,
  createdAt: user.createdAt,
});

// ============================================================
// TOKEN MANAGEMENT
// Chỉ cấp token khi đăng nhập hoặc làm mới phiên.
// ============================================================

const issueTokenPair = async (
  user,
  metadata = {},
  familyId = generateTokenFamilyId()
) => {
  const refreshToken = generateRefreshToken();
  const tokenHash = hashRefreshToken(refreshToken);

  await RefreshToken.create({
    userId: user._id,
    tokenHash,
    familyId,
    expiresAt: getRefreshTokenExpiry(),
    createdByIp: metadata.ip || "",
    userAgent: metadata.userAgent || "",
  });

  return {
    accessToken: signAccessToken(user),
    refreshToken,
  };
};

const revokeTokenFamily = async (
  familyId,
  revokedAt = new Date()
) => {
  await RefreshToken.updateMany(
    {
      familyId,
      revokedAt: null,
    },
    {
      $set: {
        revokedAt,
      },
    }
  );
};

// ============================================================
// REGISTER STUDENT
// Đăng ký học viên, KHÔNG tự động đăng nhập.
// ============================================================

export const register = async (
  { fullName, email, password },
  _metadata = {}
) => {
  const normalizedEmail = normalizeEmail(email);

  const existingUser = await User.findOne({
    email: normalizedEmail,
  }).lean();

  if (existingUser) {
    throw createHttpError(
      "Email đã được sử dụng.",
      409
    );
  }

  const passwordHash = await hashPassword(password);

  const user = await User.create({
    fullName: fullName.trim(),
    email: normalizedEmail,
    passwordHash,
    role: "student",
    status: "active",
  });

  // Không cấp JWT sau khi đăng ký.
  // Người dùng phải đăng nhập bằng email và mật khẩu.

  return {
    user: toPublicUser(user),
  };
};

// ============================================================
// REGISTER INSTRUCTOR
// Đăng ký giảng viên trực tiếp, KHÔNG cần xét duyệt.
// KHÔNG tự động đăng nhập sau khi đăng ký.
// ============================================================

export const registerInstructor = async (
  data,
  _metadata = {}
) => {
  const {
    fullName,
    email,
    password,
    phone,
    topic,
    experience,
    courseIdea,
    introduction = "",
  } = data ?? {};

  // ----------------------------------------------------------
  // 1. Kiểm tra kiểu dữ liệu
  // ----------------------------------------------------------

  const fields = [
    fullName,
    email,
    password,
    phone,
    topic,
    experience,
    courseIdea,
    introduction,
  ];

  if (
    fields.some(
      (value) => typeof value !== "string"
    )
  ) {
    throw createHttpError(
      "Thông tin đăng ký giảng viên không hợp lệ.",
      400
    );
  }

  // ----------------------------------------------------------
  // 2. Chuẩn hóa dữ liệu
  // ----------------------------------------------------------

  const name = fullName.trim();

  const normalizedEmail = normalizeEmail(email);

  const normalizedPhone = phone.replace(
    /[\s.-]/g,
    ""
  );

  const normalizedTopic = topic.trim();

  const normalizedExperience = experience.trim();

  const normalizedCourse = courseIdea.trim();

  const normalizedIntroduction =
    introduction.trim();

  // ----------------------------------------------------------
  // 3. Kiểm tra họ tên
  // ----------------------------------------------------------

  if (
    name.length < 2 ||
    name.length > 120
  ) {
    throw createHttpError(
      "Họ tên phải có từ 2 đến 120 ký tự.",
      400
    );
  }

  // ----------------------------------------------------------
  // 4. Kiểm tra email
  // ----------------------------------------------------------

  const emailRegex =
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (
    !emailRegex.test(normalizedEmail) ||
    normalizedEmail.length > 254
  ) {
    throw createHttpError(
      "Địa chỉ email không hợp lệ.",
      400
    );
  }

  // ----------------------------------------------------------
  // 5. Kiểm tra mật khẩu
  // ----------------------------------------------------------

  if (
    password.length < 8 ||
    password.length > 72
  ) {
    throw createHttpError(
      "Mật khẩu phải có từ 8 đến 72 ký tự.",
      400
    );
  }

  // ----------------------------------------------------------
  // 6. Kiểm tra số điện thoại
  // ----------------------------------------------------------

  if (
    !/^\+?[0-9]{9,15}$/.test(normalizedPhone)
  ) {
    throw createHttpError(
      "Số điện thoại không hợp lệ.",
      400
    );
  }

  // ----------------------------------------------------------
  // 7. Kiểm tra lĩnh vực chuyên môn
  // ----------------------------------------------------------

  const allowedTopics = [
    "Lập trình & Công nghệ",
    "Trí tuệ nhân tạo",
    "Thiết kế",
    "Kinh doanh & Marketing",
    "Ngoại ngữ",
    "Kỹ năng mềm",
    "Khác",
  ];

  if (
    !allowedTopics.includes(normalizedTopic)
  ) {
    throw createHttpError(
      "Lĩnh vực chuyên môn không hợp lệ.",
      400
    );
  }

  // ----------------------------------------------------------
  // 8. Kiểm tra mức kinh nghiệm
  // ----------------------------------------------------------

  const experienceOptions = {
    "Dưới 1 năm": 0,
    "1 - 3 năm": 1,
    "3 - 5 năm": 3,
    "Trên 5 năm": 5,
  };

  if (
    !Object.prototype.hasOwnProperty.call(
      experienceOptions,
      normalizedExperience
    )
  ) {
    throw createHttpError(
      "Mức kinh nghiệm không hợp lệ.",
      400
    );
  }

  // ----------------------------------------------------------
  // 9. Kiểm tra tên khóa học dự kiến
  // ----------------------------------------------------------

  if (
    normalizedCourse.length < 1 ||
    normalizedCourse.length > 180
  ) {
    throw createHttpError(
      "Tên khóa học dự kiến phải có từ 1 đến 180 ký tự.",
      400
    );
  }

  // ----------------------------------------------------------
  // 10. Kiểm tra giới thiệu bản thân
  // ----------------------------------------------------------

  if (
    normalizedIntroduction.length > 5000
  ) {
    throw createHttpError(
      "Giới thiệu bản thân không được vượt quá 5000 ký tự.",
      400
    );
  }

  // ----------------------------------------------------------
  // 11. Kiểm tra email trùng
  // ----------------------------------------------------------

  const existingUser = await User.exists({
    email: normalizedEmail,
  });

  if (existingUser) {
    throw createHttpError(
      "Email đã được sử dụng.",
      409
    );
  }

  // ----------------------------------------------------------
  // 12. Tạo tài khoản và hồ sơ giảng viên
  // ----------------------------------------------------------

  let user = null;

  try {
    const passwordHash = await hashPassword(
      password
    );

    // Tạo User với quyền giảng viên.
    // Không cho request tự lựa chọn role.

    user = await User.create({
      fullName: name,
      email: normalizedEmail,
      passwordHash,
      role: "instructor",
      status: "active",
    });

    // Tạo hồ sơ giảng viên.
    // Không có applicationStatus hay bước Admin duyệt.

    await InstructorProfile.create({
      user: user._id,

      phone: normalizedPhone,

      expertise: [
        normalizedTopic,
      ],

      experienceLabel:
        normalizedExperience,

      // Giá trị đại diện cho khoảng kinh nghiệm.
      experienceYears:
        experienceOptions[normalizedExperience],

      proposedCourse:
        normalizedCourse,

      biography:
        normalizedIntroduction,

      portfolioUrl: "",
    });
  } catch (error) {
    // Hoàn tác best-effort khi tạo hồ sơ thất bại.

    if (user?._id) {
      try {
        await InstructorProfile.deleteOne({
          user: user._id,
        });

        await User.deleteOne({
          _id: user._id,
        });
      } catch (cleanupError) {
        console.error(
          "[Instructor Registration] Cleanup failed:",
          cleanupError
        );
      }
    }

    if (error?.code === 11000) {
      throw createHttpError(
        "Email đã được sử dụng.",
        409
      );
    }

    throw error;
  }

  // ----------------------------------------------------------
  // 13. Trả kết quả đăng ký
  // KHÔNG tạo accessToken hay refreshToken.
  // ----------------------------------------------------------

  return {
    user: toPublicUser(user),
  };
};

// ============================================================
// LOGIN
// Đăng nhập chung cho Student, Instructor và Admin.
// Chỉ sau đăng nhập thành công mới cấp JWT.
// ============================================================

export const login = async (
  { email, password },
  metadata = {}
) => {
  const normalizedEmail = normalizeEmail(email);

  const user = await User.findOne({
    email: normalizedEmail,
  }).select("+passwordHash");

  if (!user) {
    throw createHttpError(
      "Email hoặc mật khẩu không chính xác.",
      401
    );
  }

  const isPasswordValid = await comparePassword(
    password,
    user.passwordHash
  );

  if (!isPasswordValid) {
    throw createHttpError(
      "Email hoặc mật khẩu không chính xác.",
      401
    );
  }

  if (user.status !== "active") {
    throw createHttpError(
      "Tài khoản đã bị khóa.",
      403
    );
  }

  const tokens = await issueTokenPair(
    user,
    metadata
  );

  return {
    user: toPublicUser(user),
    ...tokens,
  };
};

// ============================================================
// REFRESH TOKEN
// Giữ nguyên cơ chế xoay vòng refresh token.
// ============================================================

export const refresh = async (
  rawRefreshToken,
  metadata = {}
) => {
  if (
    typeof rawRefreshToken !== "string" ||
    rawRefreshToken.length < 40
  ) {
    throw createHttpError(
      "Refresh token không hợp lệ.",
      401
    );
  }

  const tokenHash = hashRefreshToken(
    rawRefreshToken
  );

  const storedToken = await RefreshToken.findOne({
    tokenHash,
  }).select("+tokenHash");

  if (!storedToken) {
    throw createHttpError(
      "Refresh token không hợp lệ hoặc đã hết hạn.",
      401
    );
  }

  const now = new Date();

  // Token đã bị thu hồi hoặc sử dụng lại.
  if (storedToken.revokedAt) {
    await revokeTokenFamily(
      storedToken.familyId,
      now
    );

    throw createHttpError(
      "Refresh token đã được sử dụng hoặc bị thu hồi. Vui lòng đăng nhập lại.",
      401
    );
  }

  // Token hết hạn.
  if (storedToken.expiresAt <= now) {
    storedToken.revokedAt = now;

    await storedToken.save();

    throw createHttpError(
      "Refresh token đã hết hạn. Vui lòng đăng nhập lại.",
      401
    );
  }

  // Kiểm tra tài khoản.
  const user = await User.findById(
    storedToken.userId
  ).select(
    "_id fullName email avatarUrl role status createdAt"
  );

  if (
    !user ||
    user.status !== "active"
  ) {
    await revokeTokenFamily(
      storedToken.familyId,
      now
    );

    throw createHttpError(
      "Tài khoản không tồn tại hoặc đã bị khóa.",
      401
    );
  }

  // Tiêu thụ refresh token cũ một cách atomic.
  const consumedToken =
    await RefreshToken.findOneAndUpdate(
      {
        _id: storedToken._id,
        revokedAt: null,
        expiresAt: { $gt: now },
      },
      {
        $set: {
          revokedAt: now,
        },
      },
      {
        new: true,
      }
    );

  if (!consumedToken) {
    const latestToken =
      await RefreshToken.findById(
        storedToken._id
      ).select("familyId revokedAt");

    if (latestToken?.revokedAt) {
      await revokeTokenFamily(
        storedToken.familyId,
        now
      );
    }

    throw createHttpError(
      "Refresh token không còn hiệu lực. Vui lòng đăng nhập lại.",
      401
    );
  }

  // Cấp refresh token mới.
  try {
    const nextRefreshToken =
      generateRefreshToken();

    const nextTokenHash =
      hashRefreshToken(nextRefreshToken);

    await RefreshToken.create({
      userId: user._id,
      tokenHash: nextTokenHash,
      familyId: storedToken.familyId,
      expiresAt: getRefreshTokenExpiry(),
      createdByIp: metadata.ip || "",
      userAgent: metadata.userAgent || "",
    });

    await RefreshToken.updateOne(
      {
        _id: storedToken._id,
      },
      {
        $set: {
          replacedByTokenHash: nextTokenHash,
        },
      }
    );

    return {
      user: toPublicUser(user),
      accessToken: signAccessToken(user),
      refreshToken: nextRefreshToken,
    };
  } catch (error) {
    // Không khôi phục token cũ nếu cấp token mới thất bại.
    throw error;
  }
};

// ============================================================
// LOGOUT
// ============================================================

export const logout = async (
  rawRefreshToken
) => {
  if (
    typeof rawRefreshToken !== "string" ||
    !rawRefreshToken
  ) {
    return;
  }

  const tokenHash = hashRefreshToken(
    rawRefreshToken
  );

  await RefreshToken.updateOne(
    {
      tokenHash,
      revokedAt: null,
    },
    {
      $set: {
        revokedAt: new Date(),
      },
    }
  );
};

// ============================================================
// LOGOUT ALL DEVICES
// ============================================================

export const logoutAll = async (
  userId
) => {
  await RefreshToken.updateMany(
    {
      userId,
      revokedAt: null,
    },
    {
      $set: {
        revokedAt: new Date(),
      },
    }
  );
};

// ============================================================
// GET CURRENT USER
// ============================================================

export const getCurrentUser = async (
  userId
) => {
  const user = await User.findById(
    userId
  ).select(
    "_id fullName email avatarUrl role status createdAt updatedAt"
  );

  if (
    !user ||
    user.status !== "active"
  ) {
    throw createHttpError(
      "Tài khoản không tồn tại hoặc đã bị khóa.",
      401
    );
  }

  return {
    id: user._id,
    fullName: user.fullName,
    email: user.email,
    avatarUrl: user.avatarUrl,
    role: user.role,
    status: user.status,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
};
