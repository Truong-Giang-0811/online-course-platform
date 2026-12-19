import * as authService from "../services/auth.service.js";
import { getPasswordError } from "../utils/password.js";

const sendError = (res, error) => {
  const statusCode = error.statusCode || 500;
  if (statusCode >= 500) console.error("[Auth]", error);

  return res.status(statusCode).json({
    success: false,
    message: statusCode >= 500 ? "Đã xảy ra lỗi máy chủ." : error.message,
    ...(error.errorCode ? { code: error.errorCode } : {}),
  });
};

const getRequestMetadata = (req) => ({
  ip: req.ip,
  userAgent: req.get("user-agent") || "",
});

export const register = async (req, res) => {
  try {
    const { fullName, email, password } = req.body;

    if (typeof fullName !== "string" || typeof email !== "string" || typeof password !== "string") {
      return res.status(400).json({ success: false, message: "Vui lòng cung cấp họ tên, email và mật khẩu hợp lệ." });
    }
    if (fullName.trim().length < 2 || fullName.trim().length > 120) {
      return res.status(400).json({ success: false, message: "Họ tên phải có từ 2 đến 120 ký tự." });
    }

    const normalizedEmail = email.trim();
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailPattern.test(normalizedEmail) || normalizedEmail.length > 254) {
      return res.status(400).json({ success: false, message: "Email không hợp lệ." });
    }
    const passwordError = getPasswordError(password);
    if (passwordError) {
      return res.status(400).json({ success: false, message: passwordError });
    }

    const result = await authService.register(
      { fullName, email: normalizedEmail, password },
      getRequestMetadata(req)
    );

    return res.status(201).json({ success: true, message: "Đăng ký tài khoản thành công.", data: result });
  } catch (error) {
    if (error.code === 11000) {
      error.statusCode = 409;
      error.message = "Email đã được sử dụng.";
    }
    return sendError(res, error);
  }
};

export const registerInstructor = async (req, res) => {
  try {
    const {
      fullName,
      email,
      password,
      phone,
      topic,
      experience,
      courseIdea,
      introduction = "",
    } = req.body ?? {};

    const result = await authService.registerInstructor(
      {
        fullName,
        email,
        password,
        phone,
        topic,
        experience,
        courseIdea,
        introduction,
      },
      getRequestMetadata(req)
    );

    return res.status(201).json({
      success: true,
      message: "Đăng ký giảng viên thành công.",
      data: result,
    });
  } catch (error) {
    if (error.code === 11000) {
      error.statusCode = 409;
      error.message = "Email đã được sử dụng.";
    }

    return sendError(res, error);
  }
};

export const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
      return res.status(400).json({ success: false, message: "Vui lòng cung cấp email và mật khẩu." });
    }

    const result = await authService.login({ email, password }, getRequestMetadata(req));
    return res.status(200).json({ success: true, message: "Đăng nhập thành công.", data: result });
  } catch (error) {
    return sendError(res, error);
  }
};

export const refresh = async (req, res) => {
  try {
    const { refreshToken } = req.body;
    if (typeof refreshToken !== "string" || !refreshToken) {
      return res.status(400).json({ success: false, message: "Vui lòng cung cấp refreshToken." });
    }

    const result = await authService.refresh(refreshToken, getRequestMetadata(req));
    return res.status(200).json({ success: true, message: "Làm mới token thành công.", data: result });
  } catch (error) {
    return sendError(res, error);
  }
};

export const logout = async (req, res) => {
  try {
    const { refreshToken } = req.body;
    await authService.logout(refreshToken);
    return res.status(200).json({ success: true, message: "Đăng xuất thành công." });
  } catch (error) {
    return sendError(res, error);
  }
};

export const logoutAll = async (req, res) => {
  try {
    await authService.logoutAll(req.user.id);
    return res.status(200).json({ success: true, message: "Đã đăng xuất khỏi tất cả phiên." });
  } catch (error) {
    return sendError(res, error);
  }
};

export const getMe = async (req, res) => {
  try {
    const user = await authService.getCurrentUser(req.user.id);
    return res.status(200).json({ success: true, data: { user } });
  } catch (error) {
    return sendError(res, error);
  }
};

// ============================================================
// OTP EMAIL, QUÊN MẬT KHẨU, GOOGLE, 2FA
// ============================================================

const isText = (value, max = 4096) => typeof value === "string" && value.trim() !== "" && value.length <= max;

const badRequest = (res, message) => res.status(400).json({ success: false, message });

const GENERIC_SENT = "Nếu email hợp lệ, mã xác thực đã được gửi. Vui lòng kiểm tra hộp thư (kể cả thư rác).";

export const verifyEmail = async (req, res) => {
  try {
    const { email, code } = req.body ?? {};
    if (!isText(email, 254) || !isText(code, 10)) return badRequest(res, "Vui lòng nhập email và mã xác thực.");
    await authService.verifyEmail({ email, code });
    return res.status(200).json({ success: true, message: "Xác thực email thành công. Bạn có thể đăng nhập." });
  } catch (error) {
    return sendError(res, error);
  }
};

export const resendVerification = async (req, res) => {
  try {
    const { email } = req.body ?? {};
    if (!isText(email, 254)) return badRequest(res, "Vui lòng nhập email.");
    await authService.resendVerification(email);
    return res.status(200).json({ success: true, message: GENERIC_SENT });
  } catch (error) {
    return sendError(res, error);
  }
};

export const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body ?? {};
    if (!isText(email, 254)) return badRequest(res, "Vui lòng nhập email.");
    await authService.forgotPassword(email);
    return res.status(200).json({ success: true, message: GENERIC_SENT });
  } catch (error) {
    return sendError(res, error);
  }
};

export const verifyResetCode = async (req, res) => {
  try {
    const { email, code } = req.body ?? {};
    if (!isText(email, 254) || !isText(code, 10)) return badRequest(res, "Vui lòng nhập email và mã xác thực.");
    await authService.verifyResetCode({ email, code });
    return res.status(200).json({ success: true, message: "Mã hợp lệ. Vui lòng tạo mật khẩu mới." });
  } catch (error) {
    return sendError(res, error);
  }
};

export const resetPassword = async (req, res) => {
  try {
    const { email, code, newPassword } = req.body ?? {};
    if (!isText(email, 254) || !isText(code, 10) || typeof newPassword !== "string") {
      return badRequest(res, "Vui lòng nhập đầy đủ email, mã xác thực và mật khẩu mới.");
    }
    await authService.resetPassword({ email, code, newPassword });
    return res.status(200).json({ success: true, message: "Đặt lại mật khẩu thành công. Vui lòng đăng nhập bằng mật khẩu mới." });
  } catch (error) {
    return sendError(res, error);
  }
};

export const googleLogin = async (req, res) => {
  try {
    const { credential } = req.body ?? {};
    if (!isText(credential)) return badRequest(res, "Thiếu thông tin đăng nhập Google.");
    const result = await authService.loginWithGoogle(credential, getRequestMetadata(req));
    return res.status(200).json({ success: true, message: "Đăng nhập thành công.", data: result });
  } catch (error) {
    return sendError(res, error);
  }
};

export const verifyTwoFactorLogin = async (req, res) => {
  try {
    const { twoFactorToken, code } = req.body ?? {};
    if (!isText(twoFactorToken) || !isText(code, 20)) return badRequest(res, "Vui lòng nhập mã xác thực 2 lớp.");
    const result = await authService.verifyTwoFactorLogin({ twoFactorToken, code }, getRequestMetadata(req));
    return res.status(200).json({ success: true, message: "Đăng nhập thành công.", data: result });
  } catch (error) {
    return sendError(res, error);
  }
};

export const setupTwoFactor = async (req, res) => {
  try {
    const result = await authService.setupTwoFactor(req.user.id);
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    return sendError(res, error);
  }
};

export const enableTwoFactor = async (req, res) => {
  try {
    const { code } = req.body ?? {};
    if (!isText(code, 10)) return badRequest(res, "Vui lòng nhập mã 6 số từ ứng dụng xác thực.");
    const result = await authService.enableTwoFactor(req.user.id, code);
    return res.status(200).json({ success: true, message: "Đã bật xác thực 2 lớp.", data: result });
  } catch (error) {
    return sendError(res, error);
  }
};

export const disableTwoFactor = async (req, res) => {
  try {
    const { code } = req.body ?? {};
    if (!isText(code, 20)) return badRequest(res, "Vui lòng nhập mã xác thực hoặc mã dự phòng.");
    await authService.disableTwoFactor(req.user.id, code);
    return res.status(200).json({ success: true, message: "Đã tắt xác thực 2 lớp." });
  } catch (error) {
    return sendError(res, error);
  }
};
