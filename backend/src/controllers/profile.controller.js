
import * as profileService from "../services/profile.service.js";

const handleError = (res, error) => {
  const statusCode = error.statusCode || 500;

  if (statusCode >= 500) {
    console.error("[Profile Controller]", error);
  }

  return res.status(statusCode).json({
    success: false,
    message:
      statusCode >= 500
        ? "Đã xảy ra lỗi máy chủ."
        : error.message,
  });
};

// GET /api/profile
export const getMyProfile = async (req, res) => {
  try {
    const result = await profileService.getMyProfile(
      req.user.id
    );

    return res.status(200).json({
      success: true,
      message: "Lấy thông tin hồ sơ thành công.",
      data: result,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// PATCH /api/profile
export const updateMyProfile = async (req, res) => {
  try {
    const result = await profileService.updateMyProfile(
      req.user.id,
      req.body
    );

    return res.status(200).json({
      success: true,
      message: "Cập nhật thông tin cá nhân thành công.",
      data: result,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// PATCH /api/profile/password
export const changeMyPassword = async (req, res) => {
  try {
    const result = await profileService.changeMyPassword(
      req.user.id,
      req.body
    );

    return res.status(200).json({
      success: true,
      message:
        "Đổi mật khẩu thành công. Vui lòng đăng nhập lại.",
      data: result,
    });
  } catch (error) {
    return handleError(res, error);
  }
};
