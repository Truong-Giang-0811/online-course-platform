
import mongoose from "mongoose";

import {
  InstructorProfile,
  RefreshToken,
  User,
} from "../models/index.js";

// ============================================================
// HELPERS
// ============================================================

const createError = (message, statusCode = 400) =>
  Object.assign(new Error(message), { statusCode });

const validId = (id) => mongoose.isValidObjectId(id);

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const EXPERIENCE_OPTIONS = [
  "",
  "Dưới 1 năm",
  "1 - 3 năm",
  "3 - 5 năm",
  "Trên 5 năm",
];

// ============================================================
// SERIALIZE INSTRUCTOR
// Không còn trường xét duyệt
// ============================================================

const serialize = (user, profile) => ({
  _id: user._id,
  fullName: user.fullName,
  email: user.email,
  avatarUrl: user.avatarUrl || "",
  role: user.role,
  accountStatus: user.status,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,

  profile: profile
    ? {
        _id: profile._id,

        phone: profile.phone || "",

        expertise: profile.expertise || [],

        experienceYears:
          profile.experienceYears ?? 0,

        experienceLabel:
          profile.experienceLabel || "",

        biography: profile.biography || "",

        proposedCourse:
          profile.proposedCourse || "",

        portfolioUrl:
          profile.portfolioUrl || "",

        createdAt: profile.createdAt,
        updatedAt: profile.updatedAt,
      }
    : null,
});

// ============================================================
// VALIDATE PROFILE
// ============================================================

const validateProfilePayload = (data = {}) => {
  const result = {};

  // Lĩnh vực chuyên môn
  if (data.expertise !== undefined) {
    if (
      !Array.isArray(data.expertise) ||
      data.expertise.some(
        (item) => typeof item !== "string"
      )
    ) {
      throw createError(
        "Lĩnh vực chuyên môn phải là mảng chuỗi."
      );
    }

    result.expertise = [
      ...new Set(
        data.expertise
          .map((item) => item.trim())
          .filter(Boolean)
      ),
    ];
  }

  // Số năm kinh nghiệm
  if (data.experienceYears !== undefined) {
    const years = Number(data.experienceYears);

    if (
      !Number.isInteger(years) ||
      years < 0 ||
      years > 80
    ) {
      throw createError(
        "Số năm kinh nghiệm phải từ 0 đến 80."
      );
    }

    result.experienceYears = years;
  }

  // Mức kinh nghiệm
  if (data.experienceLabel !== undefined) {
    if (
      typeof data.experienceLabel !== "string" ||
      !EXPERIENCE_OPTIONS.includes(
        data.experienceLabel.trim()
      )
    ) {
      throw createError(
        "Mức kinh nghiệm không hợp lệ."
      );
    }

    result.experienceLabel =
      data.experienceLabel.trim();
  }

  // Số điện thoại
  if (data.phone !== undefined) {
    if (typeof data.phone !== "string") {
      throw createError(
        "Số điện thoại không hợp lệ."
      );
    }

    const phone = data.phone.replace(
      /[\s.-]/g,
      ""
    );

    if (
      phone &&
      !/^\+?[0-9]{9,15}$/.test(phone)
    ) {
      throw createError(
        "Số điện thoại phải có từ 9 đến 15 chữ số."
      );
    }

    result.phone = phone;
  }

  // Giới thiệu bản thân
  if (data.biography !== undefined) {
    if (
      typeof data.biography !== "string" ||
      data.biography.length > 5000
    ) {
      throw createError(
        "Giới thiệu bản thân không hợp lệ hoặc vượt quá 5000 ký tự."
      );
    }

    result.biography = data.biography.trim();
  }

  // Khóa học dự kiến
  if (data.proposedCourse !== undefined) {
    if (
      typeof data.proposedCourse !== "string" ||
      data.proposedCourse.trim().length > 180
    ) {
      throw createError(
        "Tên khóa học dự kiến không hợp lệ hoặc vượt quá 180 ký tự."
      );
    }

    result.proposedCourse =
      data.proposedCourse.trim();
  }

  // Portfolio
  if (data.portfolioUrl !== undefined) {
    if (
      typeof data.portfolioUrl !== "string" ||
      data.portfolioUrl.length > 2048
    ) {
      throw createError(
        "Portfolio URL không hợp lệ."
      );
    }

    const value = data.portfolioUrl.trim();

    if (
      value &&
      !/^https?:\/\//i.test(value)
    ) {
      throw createError(
        "Portfolio URL phải bắt đầu bằng http:// hoặc https://."
      );
    }

    result.portfolioUrl = value;
  }

  return result;
};

// ============================================================
// GET OR CREATE PROFILE
// Giữ tương thích với giảng viên cũ
// ============================================================

const getProfile = async (userId) => {
  let profile = await InstructorProfile.findOne({
    user: userId,
  });

  if (!profile) {
    try {
      profile = await InstructorProfile.create({
        user: userId,
      });
    } catch (error) {
      // Tránh lỗi khi hai request cùng tạo hồ sơ.
      if (error.code !== 11000) {
        throw error;
      }

      profile = await InstructorProfile.findOne({
        user: userId,
      });

      if (!profile) {
        throw error;
      }
    }
  }

  return profile;
};

// ============================================================
// GET INSTRUCTORS
// Danh sách giảng viên cho Admin
// ============================================================

export const getInstructors = async (
  query = {}
) => {
  const page = Math.max(
    1,
    Number.parseInt(query.page, 10) || 1
  );

  const limit = Math.min(
    50,
    Math.max(
      1,
      Number.parseInt(query.limit, 10) || 10
    )
  );

  const filter = {
    role: "instructor",
  };

  // Lọc tài khoản đang hoạt động hoặc bị khóa
  if (query.accountStatus) {
    if (
      !["active", "locked"].includes(
        query.accountStatus
      )
    ) {
      throw createError(
        "Trạng thái tài khoản không hợp lệ."
      );
    }

    filter.status = query.accountStatus;
  }

  // Tìm kiếm theo họ tên/email
  if (query.keyword !== undefined) {
    if (typeof query.keyword !== "string") {
      throw createError(
        "Từ khóa tìm kiếm không hợp lệ."
      );
    }

    if (query.keyword.trim()) {
      const regex = new RegExp(
        escapeRegex(query.keyword.trim()),
        "i"
      );

      filter.$or = [
        { fullName: regex },
        { email: regex },
      ];
    }
  }

  // Sắp xếp
  const allowedSort = [
    "fullName",
    "email",
    "createdAt",
    "updatedAt",
  ];

  const sortBy = allowedSort.includes(
    query.sortBy
  )
    ? query.sortBy
    : "createdAt";

  const sortOrder =
    query.sortOrder === "asc" ? 1 : -1;

  const pipeline = [
    {
      $match: filter,
    },
    {
      $lookup: {
        from: InstructorProfile.collection.name,
        localField: "_id",
        foreignField: "user",
        as: "instructorProfile",
      },
    },
    {
      $unwind: {
        path: "$instructorProfile",
        preserveNullAndEmptyArrays: true,
      },
    },
    {
      $sort: {
        [sortBy]: sortOrder,
        _id: 1,
      },
    },
    {
      $facet: {
        data: [
          {
            $skip: (page - 1) * limit,
          },
          {
            $limit: limit,
          },
          {
            $project: {
              fullName: 1,
              email: 1,
              avatarUrl: 1,
              role: 1,
              status: 1,
              createdAt: 1,
              updatedAt: 1,
              profile: "$instructorProfile",
            },
          },
        ],
        metadata: [
          {
            $count: "total",
          },
        ],
      },
    },
  ];

  const [result] = await User.aggregate(
    pipeline
  );

  const total =
    result?.metadata?.[0]?.total || 0;

  const instructors = (
    result?.data || []
  ).map((item) =>
    serialize(
      {
        _id: item._id,
        fullName: item.fullName,
        email: item.email,
        avatarUrl: item.avatarUrl,
        role: item.role,
        status: item.status,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      },
      item.profile
    )
  );

  return {
    instructors,

    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
};

// ============================================================
// GET INSTRUCTOR BY ID
// ============================================================

export const getInstructorById = async (
  id
) => {
  if (!validId(id)) {
    throw createError(
      "Instructor ID không hợp lệ."
    );
  }

  const user = await User.findOne({
    _id: id,
    role: "instructor",
  })
    .select(
      "fullName email avatarUrl role status createdAt updatedAt"
    )
    .lean();

  if (!user) {
    throw createError(
      "Không tìm thấy giảng viên.",
      404
    );
  }

  const profile = await getProfile(
    user._id
  );

  return serialize(
    user,
    profile.toObject()
  );
};

// ============================================================
// UPDATE INSTRUCTOR
// Admin chỉnh sửa thông tin giảng viên
// ============================================================

export const updateInstructor = async (
  id,
  data = {}
) => {
  if (!validId(id)) {
    throw createError(
      "Instructor ID không hợp lệ."
    );
  }

  if (
    !data ||
    typeof data !== "object" ||
    Array.isArray(data)
  ) {
    throw createError(
      "Dữ liệu cập nhật không hợp lệ."
    );
  }

  const user = await User.findOne({
    _id: id,
    role: "instructor",
  });

  if (!user) {
    throw createError(
      "Không tìm thấy giảng viên.",
      404
    );
  }

  const userUpdates = {};

  // Họ tên
  if (data.fullName !== undefined) {
    if (
      typeof data.fullName !== "string" ||
      !data.fullName.trim() ||
      data.fullName.trim().length > 120
    ) {
      throw createError(
        "Họ tên phải từ 1 đến 120 ký tự."
      );
    }

    userUpdates.fullName =
      data.fullName.trim();
  }

  // Email
  if (data.email !== undefined) {
    if (
      typeof data.email !== "string" ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        data.email.trim()
      ) ||
      data.email.trim().length > 254
    ) {
      throw createError(
        "Email không hợp lệ."
      );
    }

    userUpdates.email =
      data.email.trim().toLowerCase();

    const exists = await User.exists({
      email: userUpdates.email,
      _id: { $ne: id },
    });

    if (exists) {
      throw createError(
        "Email đã được sử dụng.",
        409
      );
    }
  }

  // Avatar
  if (data.avatarUrl !== undefined) {
    if (
      typeof data.avatarUrl !== "string" ||
      data.avatarUrl.length > 2048
    ) {
      throw createError(
        "Avatar URL không hợp lệ."
      );
    }

    userUpdates.avatarUrl =
      data.avatarUrl.trim();
  }

  // Các trường hồ sơ
  const profileUpdates =
    validateProfilePayload(data);

  try {
    if (
      Object.keys(userUpdates).length
    ) {
      Object.assign(
        user,
        userUpdates
      );

      await user.save();
    }

    const profile = await getProfile(id);

    if (
      Object.keys(profileUpdates).length
    ) {
      Object.assign(
        profile,
        profileUpdates
      );

      await profile.save();
    }

    return serialize(
      user.toObject(),
      profile.toObject()
    );
  } catch (error) {
    if (error?.code === 11000) {
      throw createError(
        "Email đã được sử dụng.",
        409
      );
    }

    throw error;
  }
};

// ============================================================
// UPDATE ACCOUNT STATUS
// Admin khóa / mở khóa giảng viên
// KHÔNG liên quan đến xét duyệt đăng ký
// ============================================================

export const updateAccountStatus = async (
  id,
  status,
  adminId
) => {
  if (!validId(id)) {
    throw createError(
      "Instructor ID không hợp lệ."
    );
  }

  if (
    !["active", "locked"].includes(
      status
    )
  ) {
    throw createError(
      "Trạng thái tài khoản không hợp lệ."
    );
  }

  if (
    String(id) === String(adminId)
  ) {
    throw createError(
      "Không thể tự khóa tài khoản đang đăng nhập.",
      403
    );
  }

  const user =
    await User.findOneAndUpdate(
      {
        _id: id,
        role: "instructor",
      },
      {
        $set: {
          status,
        },
      },
      {
        new: true,
        runValidators: true,
      }
    )
      .select(
        "fullName email avatarUrl role status createdAt updatedAt"
      )
      .lean();

  if (!user) {
    throw createError(
      "Không tìm thấy giảng viên.",
      404
    );
  }

  // Khi khóa tài khoản, thu hồi refresh token.
  if (status === "locked") {
    await RefreshToken.updateMany(
      {
        userId: id,
        revokedAt: null,
      },
      {
        $set: {
          revokedAt: new Date(),
        },
      }
    );
  }

  const profile =
    await InstructorProfile.findOne({
      user: id,
    }).lean();

  return serialize(
    user,
    profile
  );
};

// ============================================================
// INSTRUCTOR STATS
// Không còn pending / approved / rejected
// ============================================================

export const getInstructorStats = async () => {
  const [
    total,
    active,
    locked,
  ] = await Promise.all([
    User.countDocuments({
      role: "instructor",
    }),

    User.countDocuments({
      role: "instructor",
      status: "active",
    }),

    User.countDocuments({
      role: "instructor",
      status: "locked",
    }),
  ]);

  return {
    total,
    active,
    locked,
  };
};

