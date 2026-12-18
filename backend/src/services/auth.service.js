
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import QRCode from "qrcode";
import { OAuth2Client } from "google-auth-library";

import User from "../models/user.model.js";
import EmailOtp from "../models/email-otp.model.js";
import InstructorProfile from "../models/instructor-profile.model.js";
import RefreshToken from "../models/refresh-token.model.js";

import {
  hashPassword,
  getPasswordError,
  comparePassword,
} from "../utils/password.js";

import { signAccessToken } from "../utils/jwt.js";
import { sendOtpEmail } from "../utils/mailer.js";
import {
  buildOtpAuthUrl,
  decryptSecret,
  encryptSecret,
  generateBackupCodes,
  generateTotpSecret,
  sha256,
  verifyTotp,
} from "../utils/totp.js";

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
  twoFactorEnabled: Boolean(user.twoFactorEnabled),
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
    emailVerified: false,
  });

  await sendVerificationOtpSafely(normalizedEmail);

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

  const passwordError = getPasswordError(password);
  if (passwordError) {
    throw createHttpError(passwordError, 400);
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
      emailVerified: false,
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

  await sendVerificationOtpSafely(normalizedEmail);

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

  if (user.emailVerified === false) {
    const error = createHttpError(
      "Email chưa được xác thực. Vui lòng nhập mã OTP đã gửi tới email của bạn.",
      403
    );
    error.errorCode = "EMAIL_NOT_VERIFIED";
    throw error;
  }

  return completeLogin(user, metadata);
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
    "_id fullName email avatarUrl role status twoFactorEnabled createdAt updatedAt"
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
    twoFactorEnabled: Boolean(user.twoFactorEnabled),
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
};

// ============================================================
// HOÀN TẤT ĐĂNG NHẬP
// Tài khoản bật 2FA chỉ nhận twoFactorToken (5 phút), phải nhập mã TOTP mới được cấp JWT.
// ============================================================

const JWT_ISSUER = "online-course-api";
const TWO_FACTOR_AUDIENCE = "online-course-2fa";

const signTwoFactorToken = (user) =>
  jwt.sign(
    { sub: user._id.toString(), typ: "2fa" },
    process.env.JWT_SECRET,
    { expiresIn: "5m", issuer: JWT_ISSUER, audience: TWO_FACTOR_AUDIENCE }
  );

const completeLogin = async (user, metadata = {}) => {
  if (user.twoFactorEnabled) {
    return {
      twoFactorRequired: true,
      twoFactorToken: signTwoFactorToken(user),
    };
  }

  return {
    user: toPublicUser(user),
    ...(await issueTokenPair(user, metadata)),
  };
};

// ============================================================
// MÃ OTP QUA EMAIL (xác thực email, quên mật khẩu)
// 6 số, hết hạn sau 10 phút, sai 5 lần phải xin mã mới, 60 giây mới được gửi lại.
// ============================================================

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const INVALID_OTP_MESSAGE = "Mã xác thực không đúng hoặc đã hết hạn.";

const hashOtp = (email, purpose, code) => sha256(`${purpose}:${email}:${code}`);

// Trả về false nếu vừa gửi trong 60 giây (không gửi lại).
const issueEmailOtp = async (email, purpose) => {
  const existing = await EmailOtp.findOne({ email, purpose }).lean();
  if (existing && Date.now() - new Date(existing.updatedAt).getTime() < OTP_RESEND_COOLDOWN_MS) {
    return false;
  }

  const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");

  await EmailOtp.findOneAndUpdate(
    { email, purpose },
    {
      $set: {
        codeHash: hashOtp(email, purpose, code),
        attempts: 0,
        expiresAt: new Date(Date.now() + OTP_TTL_MS),
      },
    },
    { upsert: true }
  );

  await sendOtpEmail(email, code, purpose);
  return true;
};

const sendVerificationOtpSafely = async (email) => {
  try {
    await issueEmailOtp(email, "verify_email");
  } catch (error) {
    // Tài khoản vẫn được tạo; người dùng bấm "Gửi lại mã" ở trang xác thực.
    console.error("[Auth] Không gửi được mã xác thực email:", error.message);
  }
};

const checkEmailOtp = async (email, purpose, code, { consume }) => {
  const record = await EmailOtp.findOne({ email, purpose });

  if (!record || record.expiresAt <= new Date()) {
    throw createHttpError(INVALID_OTP_MESSAGE, 400);
  }

  if (record.attempts >= OTP_MAX_ATTEMPTS) {
    await EmailOtp.deleteOne({ _id: record._id });
    throw createHttpError("Bạn đã nhập sai quá nhiều lần. Vui lòng yêu cầu mã mới.", 400);
  }

  const valid =
    typeof code === "string" &&
    /^\d{6}$/.test(code) &&
    crypto.timingSafeEqual(
      Buffer.from(record.codeHash),
      Buffer.from(hashOtp(email, purpose, code))
    );

  if (!valid) {
    await EmailOtp.updateOne({ _id: record._id }, { $inc: { attempts: 1 } });
    throw createHttpError(INVALID_OTP_MESSAGE, 400);
  }

  if (consume) {
    // Xóa có điều kiện: hai request dùng cùng mã đồng thời thì chỉ một cái thành công.
    const deleted = await EmailOtp.deleteOne({ _id: record._id });
    if (deleted.deletedCount !== 1) throw createHttpError(INVALID_OTP_MESSAGE, 400);
  }
};

export const verifyEmail = async ({ email, code }) => {
  const normalizedEmail = normalizeEmail(email);
  const user = await User.findOne({ email: normalizedEmail });

  if (!user) throw createHttpError(INVALID_OTP_MESSAGE, 400);
  if (user.emailVerified !== false) return;

  await checkEmailOtp(normalizedEmail, "verify_email", code.trim(), { consume: true });

  user.emailVerified = true;
  await user.save();
};

// Luôn trả lời giống nhau để không lộ email nào đã đăng ký.
export const resendVerification = async (email) => {
  const normalizedEmail = normalizeEmail(email);
  const user = await User.findOne({ email: normalizedEmail }).lean();

  if (user && user.emailVerified === false) {
    await issueEmailOtp(normalizedEmail, "verify_email");
  }
};

export const forgotPassword = async (email) => {
  const normalizedEmail = normalizeEmail(email);
  const user = await User.findOne({ email: normalizedEmail }).lean();

  if (user && user.status === "active") {
    await issueEmailOtp(normalizedEmail, "reset_password");
  }
};

export const verifyResetCode = async ({ email, code }) => {
  await checkEmailOtp(normalizeEmail(email), "reset_password", code.trim(), { consume: false });
};

export const resetPassword = async ({ email, code, newPassword }) => {
  const passwordError = getPasswordError(newPassword);
  if (passwordError) throw createHttpError(passwordError, 400);

  const normalizedEmail = normalizeEmail(email);
  await checkEmailOtp(normalizedEmail, "reset_password", code.trim(), { consume: true });

  const user = await User.findOne({ email: normalizedEmail });
  if (!user || user.status !== "active") throw createHttpError(INVALID_OTP_MESSAGE, 400);

  user.passwordHash = await hashPassword(newPassword);
  // Nhận được mã qua email nghĩa là đã chứng minh sở hữu email.
  user.emailVerified = true;
  await user.save();

  // Đổi mật khẩu thì đăng xuất mọi thiết bị.
  await logoutAll(user._id);
};

// ============================================================
// ĐĂNG NHẬP BẰNG GOOGLE
// Frontend gửi ID token (credential) của Google Identity Services, backend kiểm tra chữ ký và audience.
// ============================================================

const googleClient = new OAuth2Client();

export const loginWithGoogle = async (credential, metadata = {}) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) throw createHttpError("Chưa cấu hình đăng nhập Google.", 503);

  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({ idToken: credential, audience: clientId });
    payload = ticket.getPayload();
  } catch {
    throw createHttpError("Đăng nhập Google không hợp lệ.", 401);
  }

  if (!payload?.email || payload.email_verified !== true) {
    throw createHttpError("Email Google chưa được xác minh.", 401);
  }

  const email = normalizeEmail(payload.email);
  let user = await User.findOne({ email }).select("+googleId");

  if (!user) {
    user = await User.create({
      fullName: (payload.name || email.split("@")[0]).slice(0, 120),
      email,
      // Mật khẩu ngẫu nhiên không ai biết; muốn đăng nhập bằng mật khẩu thì dùng "Quên mật khẩu".
      passwordHash: await hashPassword(crypto.randomBytes(32).toString("base64url")),
      avatarUrl: payload.picture || "",
      role: "student",
      status: "active",
      emailVerified: true,
      googleId: payload.sub,
    });
  } else {
    if (user.googleId && user.googleId !== payload.sub) {
      throw createHttpError("Tài khoản Google không khớp với tài khoản này.", 401);
    }
    if (!user.googleId || user.emailVerified === false) {
      user.googleId = payload.sub;
      user.emailVerified = true;
      await user.save();
    }
  }

  if (user.status !== "active") throw createHttpError("Tài khoản đã bị khóa.", 403);

  return completeLogin(user, metadata);
};

// ============================================================
// XÁC THỰC 2 LỚP (TOTP - Google Authenticator)
// ============================================================

const TWO_FACTOR_SELECT = "+twoFactorSecret +twoFactorPendingSecret +twoFactorLastStep +twoFactorBackupCodes";
const normalizeBackupCode = (code) => code.replace(/[\s-]/g, "").toUpperCase();

// Mã TOTP mỗi mã chỉ dùng được 1 lần; mã dự phòng dùng xong bị xóa.
const consumeTwoFactorCode = async (user, rawCode) => {
  const code = typeof rawCode === "string" ? rawCode.trim() : "";

  if (/^\d{6}$/.test(code)) {
    const step = verifyTotp(decryptSecret(user.twoFactorSecret), code);
    if (step === null) return false;
    const updated = await User.updateOne(
      { _id: user._id, twoFactorLastStep: { $not: { $gte: step } } },
      { $set: { twoFactorLastStep: step } }
    );
    return updated.modifiedCount === 1;
  }

  if (!code || code.length > 20) return false;
  const hash = sha256(normalizeBackupCode(code));
  const updated = await User.updateOne(
    { _id: user._id, twoFactorBackupCodes: hash },
    { $pull: { twoFactorBackupCodes: hash } }
  );
  return updated.modifiedCount === 1;
};

export const verifyTwoFactorLogin = async ({ twoFactorToken, code }, metadata = {}) => {
  let payload;
  try {
    payload = jwt.verify(twoFactorToken, process.env.JWT_SECRET, {
      issuer: JWT_ISSUER,
      audience: TWO_FACTOR_AUDIENCE,
    });
  } catch {
    throw createHttpError("Phiên xác thực 2 lớp đã hết hạn. Vui lòng đăng nhập lại.", 401);
  }
  if (payload.typ !== "2fa") throw createHttpError("Token không hợp lệ.", 401);

  const user = await User.findById(payload.sub).select(TWO_FACTOR_SELECT);
  if (!user || user.status !== "active" || !user.twoFactorEnabled) {
    throw createHttpError("Tài khoản không tồn tại hoặc đã bị khóa.", 401);
  }

  if (!(await consumeTwoFactorCode(user, code))) {
    throw createHttpError("Mã xác thực 2 lớp không đúng.", 401);
  }

  return {
    user: toPublicUser(user),
    ...(await issueTokenPair(user, metadata)),
  };
};

export const setupTwoFactor = async (userId) => {
  const user = await User.findById(userId);
  if (!user) throw createHttpError("Không tìm thấy tài khoản.", 404);
  if (user.twoFactorEnabled) throw createHttpError("Xác thực 2 lớp đã được bật.", 400);

  const secret = generateTotpSecret();
  user.twoFactorPendingSecret = encryptSecret(secret);
  await user.save();

  const otpauthUrl = buildOtpAuthUrl(secret, user.email);
  return {
    secret,
    otpauthUrl,
    qrCodeDataUrl: await QRCode.toDataURL(otpauthUrl),
  };
};

export const enableTwoFactor = async (userId, code) => {
  const user = await User.findById(userId).select(TWO_FACTOR_SELECT);
  if (!user) throw createHttpError("Không tìm thấy tài khoản.", 404);
  if (user.twoFactorEnabled) throw createHttpError("Xác thực 2 lớp đã được bật.", 400);
  if (!user.twoFactorPendingSecret) throw createHttpError("Vui lòng tạo mã QR trước.", 400);

  const step = verifyTotp(decryptSecret(user.twoFactorPendingSecret), code.trim());
  if (step === null) throw createHttpError("Mã xác thực không đúng.", 400);

  const backupCodes = generateBackupCodes();

  user.twoFactorSecret = user.twoFactorPendingSecret;
  user.twoFactorPendingSecret = undefined;
  user.twoFactorEnabled = true;
  user.twoFactorLastStep = step;
  user.twoFactorBackupCodes = backupCodes.map((item) => sha256(normalizeBackupCode(item)));
  await user.save();

  // Mã dự phòng chỉ hiện đúng 1 lần này.
  return { backupCodes };
};

export const disableTwoFactor = async (userId, code) => {
  const user = await User.findById(userId).select(TWO_FACTOR_SELECT);
  if (!user) throw createHttpError("Không tìm thấy tài khoản.", 404);
  if (!user.twoFactorEnabled) throw createHttpError("Xác thực 2 lớp chưa được bật.", 400);

  // Trả 400 (không phải 401) để frontend không hiểu nhầm là hết phiên đăng nhập.
  if (!(await consumeTwoFactorCode(user, code))) {
    throw createHttpError("Mã xác thực không đúng.", 400);
  }

  await User.updateOne(
    { _id: user._id },
    {
      $set: { twoFactorEnabled: false },
      $unset: { twoFactorSecret: "", twoFactorPendingSecret: "", twoFactorLastStep: "", twoFactorBackupCodes: "" },
    }
  );
};
