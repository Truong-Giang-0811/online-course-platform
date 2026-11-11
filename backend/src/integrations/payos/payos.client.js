import { PayOS } from "@payos/node";

const REQUIRED_PAYOS_ENV = [
  "PAYOS_CLIENT_ID",
  "PAYOS_API_KEY",
  "PAYOS_CHECKSUM_KEY",
];

let payOSInstance = null;

const readRequiredPayOSEnv = () => {
  const missing = REQUIRED_PAYOS_ENV.filter(
    (key) => !process.env[key] || !process.env[key].trim(),
  );

  if (missing.length > 0) {
    throw new Error(
      `Thiếu cấu hình PayOS trong file .env: ${missing.join(", ")}.`,
    );
  }

  return {
    clientId: process.env.PAYOS_CLIENT_ID.trim(),
    apiKey: process.env.PAYOS_API_KEY.trim(),
    checksumKey: process.env.PAYOS_CHECKSUM_KEY.trim(),
  };
};

const assertSupportedNodeVersion = () => {
  const majorVersion = Number(process.versions.node.split(".")[0]);

  if (!Number.isFinite(majorVersion) || majorVersion < 20) {
    throw new Error(
      `PayOS SDK yêu cầu Node.js 20 trở lên. Phiên bản hiện tại: ${process.versions.node}.`,
    );
  }
};

/**
 * Khởi tạo và trả về PayOS SDK instance.
 * Khởi tạo lười để dotenv.config() trong server.js có thể chạy trước
 * khi các biến môi trường được đọc.
 */
export const getPayOSClient = () => {
  if (payOSInstance) return payOSInstance;

  assertSupportedNodeVersion();
  const credentials = readRequiredPayOSEnv();

  payOSInstance = new PayOS(credentials);
  return payOSInstance;
};

/**
 * Kiểm tra nhanh xem ba biến xác thực PayOS đã được khai báo hay chưa.
 * Hàm này không trả về hoặc ghi log giá trị bí mật.
 */
export const isPayOSConfigured = () =>
  REQUIRED_PAYOS_ENV.every(
    (key) => typeof process.env[key] === "string" && process.env[key].trim(),
  );

const readRequiredUrl = (key) => {
  const value = process.env[key]?.trim();

  if (!value) {
    throw new Error(`Thiếu cấu hình ${key} trong file .env.`);
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(value);
  } catch {
    throw new Error(`${key} phải là một URL hợp lệ.`);
  }

  const isLocalhost = ["localhost", "127.0.0.1"].includes(parsedUrl.hostname);
  if (parsedUrl.protocol !== "https:" && !(isLocalhost && parsedUrl.protocol === "http:")) {
    throw new Error(`${key} phải sử dụng HTTPS (HTTP chỉ được phép với localhost).`);
  }

  return parsedUrl.toString();
};

/**
 * Đọc URL điều hướng sau thanh toán.
 * Tách riêng khỏi khởi tạo SDK vì các URL này chỉ cần khi tạo payment link.
 */
export const getPayOSRedirectUrls = () => ({
  returnUrl: readRequiredUrl("PAYOS_RETURN_URL"),
  cancelUrl: readRequiredUrl("PAYOS_CANCEL_URL"),
});
