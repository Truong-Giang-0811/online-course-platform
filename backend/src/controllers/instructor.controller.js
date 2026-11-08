import * as instructorService from "../services/instructor.service.js";

const handleError = (res, error) => {
  console.error("Instructor Controller Error:", error);
  return res.status(error.statusCode || 500).json({ success: false, message: error.message || "Lỗi máy chủ." });
};

export const getInstructors = async (req, res) => {
  try {
    const result = await instructorService.getInstructors(req.query);
    return res.status(200).json({ success: true, message: "Lấy danh sách giảng viên thành công.", data: result.instructors, pagination: result.pagination });
  } catch (error) { return handleError(res, error); }
};
export const getInstructorById = async (req, res) => {
  try { return res.status(200).json({ success: true, message: "Lấy chi tiết giảng viên thành công.", data: await instructorService.getInstructorById(req.params.id) }); }
  catch (error) { return handleError(res, error); }
};
export const updateInstructor = async (req, res) => {
  try { return res.status(200).json({ success: true, message: "Cập nhật hồ sơ giảng viên thành công.", data: await instructorService.updateInstructor(req.params.id, req.body) }); }
  catch (error) { return handleError(res, error); }
};
export const updateApplicationStatus = async (req, res) => {
  try { return res.status(200).json({ success: true, message: "Cập nhật trạng thái hồ sơ thành công.", data: await instructorService.updateApplicationStatus(req.params.id, req.body, req.user.id) }); }
  catch (error) { return handleError(res, error); }
};
export const updateAccountStatus = async (req, res) => {
  try { return res.status(200).json({ success: true, message: "Cập nhật trạng thái tài khoản thành công.", data: await instructorService.updateAccountStatus(req.params.id, req.body.status, req.user.id) }); }
  catch (error) { return handleError(res, error); }
};
export const getInstructorStats = async (_req, res) => {
  try { return res.status(200).json({ success: true, message: "Lấy thống kê giảng viên thành công.", data: await instructorService.getInstructorStats() }); }
  catch (error) { return handleError(res, error); }
};
