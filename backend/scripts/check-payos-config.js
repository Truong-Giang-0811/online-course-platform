import dotenv from "dotenv";
import {
  getPayOSClient,
  getPayOSRedirectUrls,
  isPayOSConfigured,
} from "../src/integrations/payos/payos.client.js";

dotenv.config();

try {
  if (!isPayOSConfigured()) {
    // Gọi hàm khởi tạo để nhận thông báo cụ thể về các biến còn thiếu.
    getPayOSClient();
  }

  getPayOSClient();
  const { returnUrl, cancelUrl } = getPayOSRedirectUrls();

  console.log("[PayOS] SDK đã được khởi tạo thành công.");
  console.log(`[PayOS] Return URL: ${returnUrl}`);
  console.log(`[PayOS] Cancel URL: ${cancelUrl}`);
  console.log(
    "[PayOS] Lưu ý: bước này chỉ kiểm tra cấu hình local và khởi tạo SDK, chưa xác thực API với máy chủ PayOS.",
  );
} catch (error) {
  console.error(`[PayOS] Kiểm tra cấu hình thất bại: ${error.message}`);
  process.exitCode = 1;
}
