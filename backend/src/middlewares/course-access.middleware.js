
import {
  Course,
  Enrollment,
  InstructorProfile,
} from "../models/index.js";

// ============================================================
// HELPERS
// ============================================================

// Lấy courseId từ URL params.
const getCourseId = (req) => {
  return req.params.courseId || req.params.id;
};

// Kiểm tra giảng viên có hồ sơ hay không.
// Không còn yêu cầu Admin xét duyệt.
const hasInstructorProfile = async (userId) => {
  const profile = await InstructorProfile.exists({
    user: userId,
  });

  return Boolean(profile);
};

// ============================================================
// REQUIRE INSTRUCTOR
// Cho phép Admin hoặc giảng viên có hồ sơ hợp lệ.
// ============================================================

// Giữ tên export cũ để không làm lỗi các route đang import.
// Hàm này KHÔNG kiểm tra trạng thái xét duyệt.
export const requireInstructorProfile = async (
  req,
  res,
  next
) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Bạn cần đăng nhập.",
      });
    }

    // Admin được phép thực hiện.
    if (req.user.role === "admin") {
      return next();
    }

    if (req.user.role !== "instructor") {
      return res.status(403).json({
        success: false,
        message:
          "Chỉ giảng viên mới được thực hiện chức năng này.",
      });
    }

    // Chỉ kiểm tra hồ sơ có tồn tại.
    const hasProfile = await hasInstructorProfile(
      req.user.id
    );

    if (!hasProfile) {
      return res.status(403).json({
        success: false,
        message:
          "Không tìm thấy hồ sơ giảng viên. Vui lòng liên hệ quản trị viên.",
      });
    }

    return next();
  } catch (error) {
    console.error(
      "[Course Access] Instructor profile check:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Lỗi khi kiểm tra hồ sơ giảng viên.",
    });
  }
};

// ============================================================
// REQUIRE COURSE OWNER
// Admin: quản lý tất cả khóa học.
// Instructor: chỉ quản lý khóa học của mình.
// ============================================================

export const requireCourseOwner = async (
  req,
  res,
  next
) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Bạn cần đăng nhập.",
      });
    }

    const courseId = getCourseId(req);

    if (!courseId) {
      return res.status(400).json({
        success: false,
        message: "Thiếu courseId.",
      });
    }

    const course = await Course.findById(courseId);

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Không tìm thấy khóa học.",
      });
    }

    // Admin được quản lý tất cả khóa học.
    if (req.user.role === "admin") {
      req.course = course;
      return next();
    }

    // Học viên không có quyền quản lý khóa học.
    if (req.user.role !== "instructor") {
      return res.status(403).json({
        success: false,
        message:
          "Bạn không có quyền quản lý khóa học.",
      });
    }

    // Giảng viên phải có hồ sơ.
    // Không cần trạng thái phê duyệt.
    const hasProfile = await hasInstructorProfile(
      req.user.id
    );

    if (!hasProfile) {
      return res.status(403).json({
        success: false,
        message:
          "Không tìm thấy hồ sơ giảng viên.",
      });
    }

    // Giảng viên chỉ được quản lý khóa học của mình.
    if (
      String(course.instructor) !==
      String(req.user.id)
    ) {
      return res.status(403).json({
        success: false,
        message:
          "Bạn không có quyền quản lý khóa học này.",
      });
    }

    req.course = course;

    return next();
  } catch (error) {
    if (
      error.name === "CastError"
    ) {
      return res.status(400).json({
        success: false,
        message: "courseId không hợp lệ.",
      });
    }

    console.error(
      "[Course Access] Course ownership:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Lỗi khi kiểm tra quyền sở hữu khóa học.",
    });
  }
};

// ============================================================
// REQUIRE COURSE CONTENT ACCESS
// Admin: truy cập mọi khóa học.
// Instructor: truy cập khóa học của mình.
// Student: phải có Enrollment active.
// ============================================================

export const requireCourseContentAccess = async (
  req,
  res,
  next
) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Bạn cần đăng nhập.",
      });
    }

    const courseId = getCourseId(req);

    if (!courseId) {
      return res.status(400).json({
        success: false,
        message: "Thiếu courseId.",
      });
    }

    const course = await Course.findById(courseId);

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Không tìm thấy khóa học.",
      });
    }

    // --------------------------------------------------------
    // ADMIN
    // --------------------------------------------------------

    if (req.user.role === "admin") {
      req.course = course;
      return next();
    }

    // --------------------------------------------------------
    // INSTRUCTOR
    // --------------------------------------------------------

    if (req.user.role === "instructor") {
      const isOwner =
        String(course.instructor) ===
        String(req.user.id);

      if (!isOwner) {
        return res.status(403).json({
          success: false,
          message:
            "Bạn không có quyền truy cập nội dung khóa học này.",
        });
      }

      const hasProfile = await hasInstructorProfile(
        req.user.id
      );

      if (!hasProfile) {
        return res.status(403).json({
          success: false,
          message:
            "Không tìm thấy hồ sơ giảng viên.",
        });
      }

      req.course = course;

      return next();
    }

    // --------------------------------------------------------
    // STUDENT
    // --------------------------------------------------------

    if (req.user.role === "student") {
      if (["pending", "rejected"].includes(course.status)) {
        return res.status(403).json({
          success: false,
          message: "Nội dung khóa học đang được kiểm duyệt.",
        });
      }
      const enrollment = await Enrollment.findOne({
        student: req.user.id,
        course: course._id,
        status: "active",
      }).lean();

      if (!enrollment) {
        return res.status(403).json({
          success: false,
          message:
            "Bạn chưa đăng ký hoặc không còn quyền học khóa học này.",
        });
      }

      req.course = course;
      req.enrollment = enrollment;

      return next();
    }

    return res.status(403).json({
      success: false,
      message:
        "Bạn không có quyền truy cập nội dung khóa học.",
    });
  } catch (error) {
    if (
      error.name === "CastError"
    ) {
      return res.status(400).json({
        success: false,
        message: "courseId không hợp lệ.",
      });
    }

    console.error(
      "[Course Access] Course content access:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Lỗi khi kiểm tra quyền truy cập khóa học.",
    });
  }
};
