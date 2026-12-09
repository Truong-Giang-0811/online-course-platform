
import mongoose from "mongoose";

const { Schema } = mongoose;

const instructorProfileSchema = new Schema(
  {
    // Tài khoản giảng viên
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },

    // Số điện thoại
    phone: {
      type: String,
      trim: true,
      maxlength: 16,
      default: "",
    },

    // Lĩnh vực chuyên môn
    expertise: {
      type: [String],
      default: [],
      set: (items) =>
        Array.isArray(items)
          ? items
              .filter((item) => typeof item === "string")
              .map((item) => item.trim())
              .filter(Boolean)
          : [],
    },

    // Số năm kinh nghiệm
    experienceYears: {
      type: Number,
      min: 0,
      default: 0,
    },

    // Mức kinh nghiệm từ form đăng ký
    experienceLabel: {
      type: String,
      enum: [
        "",
        "Dưới 1 năm",
        "1 - 3 năm",
        "3 - 5 năm",
        "Trên 5 năm",
      ],
      default: "",
    },

    // Giới thiệu bản thân
    biography: {
      type: String,
      trim: true,
      maxlength: 5000,
      default: "",
    },

    // Tên khóa học dự kiến
    proposedCourse: {
      type: String,
      trim: true,
      maxlength: 180,
      default: "",
    },

    // Portfolio hoặc website cá nhân
    portfolioUrl: {
      type: String,
      trim: true,
      default: "",
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

const InstructorProfile =
  mongoose.models.InstructorProfile ||
  mongoose.model(
    "InstructorProfile",
    instructorProfileSchema
  );

export default InstructorProfile;
