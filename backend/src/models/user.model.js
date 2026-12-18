import mongoose from "mongoose";

const { Schema } = mongoose;

const userSchema = new Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    avatarUrl: {
      type: String,
      default: "",
      trim: true,
    },
    role: {
      type: String,
      enum: ["student", "instructor", "admin"],
      default: "student",
      index: true,
    },
    status: {
      type: String,
      enum: ["active", "locked"],
      default: "active",
      index: true,
    },
    // Chỉ tài khoản đăng ký mới có false; tài khoản cũ không có trường này được coi là đã xác thực.
    emailVerified: {
      type: Boolean,
    },
    googleId: {
      type: String,
      select: false,
    },
    twoFactorEnabled: {
      type: Boolean,
      default: false,
    },
    // Secret TOTP đã mã hóa AES-256-GCM (xem utils/totp.js).
    twoFactorSecret: {
      type: String,
      select: false,
    },
    twoFactorPendingSecret: {
      type: String,
      select: false,
    },
    // Bước thời gian (30s) của mã TOTP dùng gần nhất, chặn dùng lại cùng một mã.
    twoFactorLastStep: {
      type: Number,
      select: false,
    },
    // SHA-256 của các mã dự phòng chưa dùng.
    twoFactorBackupCodes: {
      type: [String],
      select: false,
    },
  },
  { timestamps: true, versionKey: false }
);

userSchema.index({ email: 1 }, { unique: true });

const User =
  mongoose.models.User || mongoose.model("User", userSchema);

export default User;
