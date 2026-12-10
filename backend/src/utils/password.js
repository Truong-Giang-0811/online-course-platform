import bcrypt from "bcryptjs";

const SALT_ROUNDS = 12;

export const hashPassword = (password) =>
  bcrypt.hash(password, SALT_ROUNDS);

export const comparePassword = (password, passwordHash) =>
  bcrypt.compare(password, passwordHash);

// Chính sách mật khẩu mạnh: ≥12 ký tự, có chữ thường, chữ hoa, chữ số, ký tự đặc biệt.
// bcrypt chỉ dùng 72 byte đầu, nên giới hạn theo byte (chữ có dấu chiếm 2–3 byte).
export const getPasswordError = (password) => {
  if (typeof password !== "string" || password.length < 12) {
    return "Mật khẩu phải có ít nhất 12 ký tự.";
  }
  if (Buffer.byteLength(password, "utf8") > 72) {
    return "Mật khẩu quá dài (tối đa 72 ký tự không dấu).";
  }
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
    return "Mật khẩu phải gồm chữ hoa, chữ thường, chữ số và ký tự đặc biệt.";
  }
  return null;
};
