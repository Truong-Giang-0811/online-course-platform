
import * as instructorService from "../services/instructor.service.js";

// ============================================================
// XỬ LÝ LỖI
// ============================================================

const handleError = (res, error) => {
  const statusCode = error.statusCode || 500;

  if (statusCode >= 500) {
    console.error("Instructor Controller Error:", error);
  }

  return res.status(statusCode).json({
    success: false,
    message:
      statusCode >= 500
        ? "Đã xảy ra lỗi máy chủ."
        : error.message,
  });
};

// ============================================================
// LẤY DANH SÁCH GIẢNG VIÊN
// ============================================================

export const getInstructors = async (req, res) => {
  try {
    const result = await instructorService.getInstructors(
      req.query
    );

    return res.status(200).json({
      success: true,
      message: "Lấy danh sách giảng viên thành công.",
      data: result.instructors,
      pagination: result.pagination,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// ============================================================
// LẤY CHI TIẾT GIẢNG VIÊN
// ============================================================

export const getInstructorById = async (req, res) => {
  try {
    const result = await instructorService.getInstructorById(
      req.params.id
    );

    return res.status(200).json({
      success: true,
      message: "Lấy chi tiết giảng viên thành công.",
      data: result,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// ============================================================
// CẬP NHẬT THÔNG TIN GIẢNG VIÊN
// ============================================================

export const updateInstructor = async (req, res) => {
  try {
    const result = await instructorService.updateInstructor(
      req.params.id,
      req.body
    );

    return res.status(200).json({
      success: true,
      message: "Cập nhật hồ sơ giảng viên thành công.",
      data: result,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// ============================================================
// KHÓA / MỞ KHÓA TÀI KHOẢN GIẢNG VIÊN
// Không liên quan đến xét duyệt đăng ký
// ============================================================

export const updateAccountStatus = async (req, res) => {
  try {
    const result = await instructorService.updateAccountStatus(
      req.params.id,
      req.body?.status,
      req.user.id
    );

    return res.status(200).json({
      success: true,
      message: "Cập nhật trạng thái tài khoản thành công.",
      data: result,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// ============================================================
// THỐNG KÊ GIẢNG VIÊN
// Tổng số, đang hoạt động, bị khóa
// ============================================================

export const getInstructorStats = async (_req, res) => {
  try {
    const result = await instructorService.getInstructorStats();

    return res.status(200).json({
      success: true,
      message: "Lấy thống kê giảng viên thành công.",
      data: result,
    });
  } catch (error) {
    return handleError(res, error);
  }
};
