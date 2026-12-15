import * as studentService from "../services/student.service.js";

const handleError = (res, error) => {
  const statusCode = error.statusCode || 500;

  if (statusCode >= 500) {
    console.error("Student Controller Error:", error);
  }

  return res.status(statusCode).json({
    success: false,
    message: statusCode >= 500 ? "Đã xảy ra lỗi máy chủ." : error.message,
  });
};

export const getStudents = async (req, res) => {
  try {
    const result = await studentService.getStudents(req.query);

    return res.status(200).json({
      success: true,
      message: "Lấy danh sách học viên thành công.",
      data: result.students,
      pagination: result.pagination,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

export const getStudentStats = async (req, res) => {
  try {
    const result = await studentService.getStudentStats();

    return res.status(200).json({
      success: true,
      message: "Lấy thống kê học viên thành công.",
      data: result,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

export const getStudentById = async (req, res) => {
  try {
    const result = await studentService.getStudentById(req.params.id);

    return res.status(200).json({
      success: true,
      message: "Lấy thông tin học viên thành công.",
      data: result,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

export const updateStudent = async (req, res) => {
  try {
    const result = await studentService.updateStudent(req.params.id, req.body);

    return res.status(200).json({
      success: true,
      message: "Cập nhật thông tin học viên thành công.",
      data: result,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

export const updateAccountStatus = async (req, res) => {
  try {
    const result = await studentService.updateAccountStatus(req.params.id, req.body?.status, req.user.id);

    return res.status(200).json({
      success: true,
      message: "Cập nhật trạng thái tài khoản thành công.",
      data: result,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

export const getStudentCourses = async (req, res) => {
  try {
    const result = await studentService.getStudentCourses(req.params.id, req.query);

    return res.status(200).json({
      success: true,
      message: "Lấy danh sách khóa học của học viên thành công.",
      data: result.courses,
      pagination: result.pagination,
    });
  } catch (error) {
    return handleError(res, error);
  }
};