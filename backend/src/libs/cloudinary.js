import { v2 as cloudinary } from "cloudinary";
import { createReadStream } from "node:fs";

let configured = false;

// Cấu hình lười để dotenv.config() trong server.js chạy trước khi đọc biến môi trường.
const getCloudinary = () => {
  if (!configured) {
    const { CLOUD_NAME, CLOUD_API_KEY, CLOUD_API_SECRET } = process.env;
    if (!CLOUD_NAME || !CLOUD_API_KEY || !CLOUD_API_SECRET) {
      throw new Error("Thiếu cấu hình CLOUD_NAME, CLOUD_API_KEY hoặc CLOUD_API_SECRET.");
    }
    cloudinary.config({
      cloud_name: CLOUD_NAME.trim(),
      api_key: CLOUD_API_KEY.trim(),
      api_secret: CLOUD_API_SECRET.trim(),
      secure: true,
    });
    configured = true;
  }
  return cloudinary;
};

// Upload buffer (từ multer memoryStorage) lên Cloudinary.
export const uploadBuffer = (buffer, options) =>
  new Promise((resolve, reject) => {
    const stream = getCloudinary().uploader.upload_stream(options, (error, result) => {
      if (error) return reject(error);
      return resolve(result);
    });
    stream.end(buffer);
  });

// Upload video từ file tạm bằng chunked upload để không nạp toàn bộ video vào RAM.
export const uploadVideoFile = (filePath, options) =>
  new Promise((resolve, reject) => {
    const stream = getCloudinary().uploader.upload_chunked_stream({
      resource_type: "video",
      chunk_size: 6_000_000,
      ...options,
    }, (error, result) => {
      if (error) {
        reader.destroy();
        return reject(error);
      }
      if (!result?.secure_url || !result?.public_id) return reject(new Error("Cloudinary không trả về thông tin video hợp lệ."));
      resolve(result);
    });
    const reader = createReadStream(filePath);
    reader.on("error", (error) => { stream.destroy(); reject(error); });
    stream.on("error", (error) => { reader.destroy(); reject(error); });
    reader.pipe(stream);
  });

  // ============================================================
// CHAT ATTACHMENTS
// ============================================================

// Tải file riêng tư lên Cloudinary.
export const uploadChatFile = (buffer, publicId) => {
  return uploadBuffer(buffer, {
    public_id: publicId,
    resource_type: "raw",
    type: "authenticated",
    overwrite: false,
  });
};

// Xóa file đính kèm.
export const deleteChatFile = async (publicId) => {
  if (!publicId) return;

  return getCloudinary().uploader.destroy(publicId, {
    resource_type: "raw",
    type: "authenticated",
    invalidate: true,
  });
};

// Tạo URL xác thực để Backend truy xuất file.
export const getChatFileUrl = (publicId) => {
  return getCloudinary().url(publicId, {
    resource_type: "raw",
    type: "authenticated",
    sign_url: true,
    secure: true,
  });
};