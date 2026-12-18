import * as dashboardService from "../services/dashboard.service.js";

export const getAdminDashboard = async (req, res) => {
  try {
    const data = await dashboardService.getAdminDashboard(req.query);

    return res.status(200).json({
      success: true,
      message: "Lấy thống kê tổng quan thành công.",
      data,
    });
  } catch (error) {
    const statusCode = error.statusCode || 500;

    if (statusCode >= 500) {
      console.error("Dashboard Error:", error);
    }

    return res.status(statusCode).json({
      success: false,
      message: statusCode >= 500 ? "Không thể tải thống kê tổng quan." : error.message,
    });
  }
};