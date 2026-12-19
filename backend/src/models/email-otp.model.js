import mongoose from "mongoose";

const { Schema } = mongoose;

// Mã OTP gửi qua email: chỉ lưu SHA-256 của mã, MongoDB tự xóa khi hết hạn (TTL index).
const emailOtpSchema = new Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true },
    purpose: { type: String, enum: ["verify_email", "reset_password"], required: true },
    codeHash: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true, versionKey: false }
);

emailOtpSchema.index({ email: 1, purpose: 1 }, { unique: true });
emailOtpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const EmailOtp =
  mongoose.models.EmailOtp || mongoose.model("EmailOtp", emailOtpSchema);

export default EmailOtp;
