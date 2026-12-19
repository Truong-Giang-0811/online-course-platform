import { getYouTubeId } from "./youtube";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Giống backend/src/utils/password.js: ≥12 ký tự, chữ thường, chữ hoa, số, ký tự đặc biệt, ≤72 byte (giới hạn bcrypt).
export const PASSWORD_RULES = [
  { text: "Ít nhất 12 ký tự", test: (p) => p.length >= 12 },
  { text: "Có chữ hoa và chữ thường", test: (p) => /[a-z]/.test(p) && /[A-Z]/.test(p) },
  { text: "Có chữ số", test: (p) => /\d/.test(p) },
  { text: "Có ký tự đặc biệt", test: (p) => /[^A-Za-z0-9]/.test(p) },
  { text: "Tối đa 72 ký tự không dấu", test: (p) => p.length > 0 && new TextEncoder().encode(p).length <= 72 },
];

export const getPasswordError = (password) => {
  if (password.length < 12) return "Mật khẩu phải có ít nhất 12 ký tự.";
  if (new TextEncoder().encode(password).length > 72) return "Mật khẩu quá dài (tối đa 72 ký tự không dấu).";
  if (!PASSWORD_RULES.slice(1, 4).every((rule) => rule.test(password))) {
    return "Mật khẩu phải gồm chữ hoa, chữ thường, chữ số và ký tự đặc biệt.";
  }
  return "";
};

// Kiểm tra giống phía backend (auth.controller.js) để báo lỗi sớm.
export const validateRegister = ({ fullName, email, password, confirmPassword }) => {
  const name = fullName.trim();
  if (name.length < 2 || name.length > 120) return "Họ tên phải có từ 2 đến 120 ký tự.";
  if (!EMAIL_PATTERN.test(email.trim()) || email.trim().length > 254) return "Email không hợp lệ.";
  const passwordError = getPasswordError(password);
  if (passwordError) return passwordError;
  if (password !== confirmPassword) return "Mật khẩu xác nhận không khớp.";
  return "";
};

// Giống course.service.js: tiêu đề, mô tả, danh mục bắt buộc; giá >= 0.
export const validateCourse = ({ title, description, category, price }) => {
  if (!title.trim() || !description.trim()) return "Tiêu đề và mô tả khóa học là bắt buộc.";
  if (title.trim().length > 180) return "Tiêu đề không được vượt quá 180 ký tự.";
  if (!category) return "Vui lòng chọn danh mục.";
  const value = Number(price);
  if (price === "" || !Number.isFinite(value) || value < 0) return "Giá khóa học phải là số lớn hơn hoặc bằng 0.";
  return "";
};

export const isHttpUrl = (value) => {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
};

// Giống lesson.service.js.
export const validateLesson = ({ title, videoUrl, videoProvider, durationSeconds, resources }) => {
  if (!title.trim()) return "Vui lòng nhập tiêu đề bài học.";
  if (title.trim().length > 180) return "Tiêu đề bài học không được vượt quá 180 ký tự.";
  if (videoUrl.trim() && !isHttpUrl(videoUrl.trim())) return "videoUrl phải là URL http/https hợp lệ.";
  const duration = Number(durationSeconds);
  if (!Number.isSafeInteger(duration) || duration < 0) return "Thời lượng phải là số nguyên không âm.";
  if (videoProvider === "youtube" && !getYouTubeId(videoUrl)) return "Vui lòng nhập liên kết video YouTube hợp lệ.";
  if (getYouTubeId(videoUrl) && duration <= 0) return "Vui lòng nhập đúng thời lượng video YouTube (giây).";
  for (const [index, r] of resources.entries()) {
    if (!r.name.trim()) return `Tên tài liệu ${index + 1} không được để trống.`;
    if (!isHttpUrl(r.url.trim())) return `URL tài liệu ${index + 1} phải là URL http/https hợp lệ.`;
  }
  return "";
};
