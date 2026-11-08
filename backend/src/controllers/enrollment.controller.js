import * as enrollmentService from "../services/enrollment.service.js";

const handleError = (res, error) => {
  console.error("Enrollment Controller Error:", error);
  return res.status(error.statusCode || 500).json({
    success: false,
    message: error.message || "Lỗi máy chủ khi xử lý đăng ký khóa học.",
  });
};

export const enrollFreeCourse = async (req, res) => {
  try {
    const data = await enrollmentService.enrollInFreeCourse(req.user.id, req.params.courseId);
    return res.status(201).json({ success: true, message: "Đăng ký khóa học thành công.", data });
  } catch (error) { return handleError(res, error); }
};

export const checkEnrollment = async (req, res) => {
  try {
    const data = await enrollmentService.checkCourseEnrollment(req.user.id, req.params.courseId);
    return res.status(200).json({ success: true, message: "Kiểm tra quyền học thành công.", data });
  } catch (error) { return handleError(res, error); }
};

export const getMyEnrollments = async (req, res) => {
  try {
    const result = await enrollmentService.getMyEnrollments(req.user.id, req.query);
    return res.status(200).json({ success: true, message: "Lấy khóa học đã đăng ký thành công.", data: result.enrollments, pagination: result.pagination });
  } catch (error) { return handleError(res, error); }
};

export const getEnrollmentById = async (req, res) => {
  try {
    const data = await enrollmentService.getEnrollmentById(req.params.id, req.user);
    return res.status(200).json({ success: true, message: "Lấy chi tiết đăng ký thành công.", data });
  } catch (error) { return handleError(res, error); }
};

export const getEnrollments = async (req, res) => {
  try {
    const result = await enrollmentService.getEnrollments(req.query);
    return res.status(200).json({ success: true, message: "Lấy danh sách đăng ký thành công.", data: result.enrollments, pagination: result.pagination });
  } catch (error) { return handleError(res, error); }
};

export const updateEnrollmentStatus = async (req, res) => {
  try {
    const data = await enrollmentService.updateEnrollmentStatus(req.params.id, req.body.status);
    return res.status(200).json({ success: true, message: "Cập nhật quyền học thành công.", data });
  } catch (error) { return handleError(res, error); }
};

export const getEnrollmentStats = async (_req, res) => {
  try {
    const data = await enrollmentService.getEnrollmentStats();
    return res.status(200).json({ success: true, message: "Lấy thống kê đăng ký thành công.", data });
  } catch (error) { return handleError(res, error); }
};
