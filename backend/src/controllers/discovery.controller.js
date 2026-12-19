import * as discoveryService from "../services/discovery.service.js";

const handleError = (res, error) => {
  console.error("Discovery Controller Error:", error);
  return res.status(error.statusCode || 500).json({
    success: false,
    message: error.message || "Lỗi máy chủ.",
  });
};

export const getDiscoveryFilters = async (_req, res) => {
  try {
    const filters = await discoveryService.getDiscoveryFilters();
    return res.status(200).json({ success: true, message: "Lấy bộ lọc khám phá thành công.", data: filters });
  } catch (error) {
    return handleError(res, error);
  }
};

export const getPublicCourses = async (req, res) => {
  try {
    const result = await discoveryService.getPublicCourses(req.query);
    return res.status(200).json({
      success: true,
      message: "Lấy danh sách khóa học công khai thành công.",
      data: result.courses,
      pagination: result.pagination,
      filters: result.filters,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

export const getPublicCourseById = async (req, res) => {
  try {
    const course = await discoveryService.getPublicCourseById(req.params.id);
    return res.status(200).json({ success: true, message: "Lấy chi tiết khóa học thành công.", data: course });
  } catch (error) {
    return handleError(res, error);
  }
};

export const getPublicCurriculum = async (req, res) => {
  try {
    return res.json({ success: true, data: await discoveryService.getPublicCurriculum(req.params.id) });
  } catch (error) { return handleError(res, error); }
};

export const getPublicLessonPreview = async (req, res) => {
  try {
    const { id, sectionId, lessonId } = req.params;
    const data = await discoveryService.getPublicLessonPreview(id, sectionId, lessonId);
    return res.set("Cache-Control", "no-store").json({ success: true, data });
  } catch (error) { return handleError(res, error); }
};
