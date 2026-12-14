
import {
  getOverview,
  getCourseStudents,
} from "../services/instructor-students.service.js";

const handleError = (res, error) => {
  const statusCode = error.statusCode || 500;

  if (statusCode >= 500) {
    console.error("Instructor Students Error:", error);
  }

  return res.status(statusCode).json({
    success: false,
    message:
      statusCode >= 500
        ? "Đã xảy ra lỗi máy chủ."
        : error.message,
  });
};

export const getMyOverview = async (req, res) => {
  try {
    const data = await getOverview(req.user.id);

    return res.status(200).json({
      success: true,
      message: "Lấy thống kê khóa học thành công.",
      data,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

export const getMyCourseStudents = async (req, res) => {
  try {
    const result = await getCourseStudents(
      req.user.id,
      req.params.courseId,
      req.query
    );

    return res.status(200).json({
      success: true,
      message: "Lấy danh sách học viên thành công.",
      data: {
        course: result.course,
        students: result.students,
      },
      pagination: result.pagination,
    });
  } catch (error) {
    return handleError(res, error);
  }
};
