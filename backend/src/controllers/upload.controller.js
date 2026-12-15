import path from "node:path";
import { randomUUID } from "node:crypto";
import { unlink } from "node:fs/promises";
import { uploadBuffer, uploadVideoFile } from "../libs/cloudinary.js";
import { getResourceType } from "../middlewares/upload.middleware.js";
import ResourceUpload from "../models/resource-upload.model.js";
import { reviewResourceContent } from "../services/ai-service.service.js";
import { scanResourceForMalware } from "../services/resource-malware.service.js";

const handleError = (res, error) => {
  console.error("Upload Controller Error:", error);
  return res.status(error.statusCode || 500).json({
    success: false,
    message: error.statusCode ? error.message : "Không thể upload file lên Cloudinary.",
  });
};

// Multer đọc tên file theo latin1 → chuyển lại UTF-8 cho tên tiếng Việt.
// Chỉ chuyển khi chuỗi toàn ký tự latin1 và kết quả là UTF-8 hợp lệ, để không giải mã hai lần.
const decodeFileName = (name) => {
  if (![...name].every((char) => char.charCodeAt(0) < 256)) return name;
  const decoded = Buffer.from(name, "latin1").toString("utf8");
  return decoded.includes("�") ? name : decoded;
};

// POST /api/uploads/image — ảnh bìa khóa học.
export const uploadImage = async (req, res) => {
  try {
    const result = await uploadBuffer(req.file.buffer, {
      folder: "online-course/images",
      resource_type: "image",
    });
    return res.status(201).json({
      success: true,
      message: "Upload ảnh thành công.",
      data: {
        url: result.secure_url,
        publicId: result.public_id,
        width: result.width,
        height: result.height,
        sizeBytes: result.bytes,
      },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// POST /api/uploads/file — tài liệu đính kèm bài học.
// Trả về đúng dạng một phần tử resources[] mà lesson.service.js chấp nhận.
export const uploadResource = async (req, res) => {
  try {
    const { buffer } = req.file;
    if (!buffer.length) {
      return res.status(400).json({ success: false, message: "Tài liệu tải lên đang trống." });
    }
    const originalName = decodeFileName(req.file.originalname);
    const type = getResourceType(originalName);
    const extension = path.extname(originalName).toLowerCase();
    const baseName = path.basename(originalName, extension).replace(/[^\p{L}\p{N}_-]+/gu, "-").slice(0, 80);

    await scanResourceForMalware(buffer);
    const contentReview = await reviewResourceContent(buffer, type);

    // resource_type "raw" giữ nguyên file (PDF, DOCX, ZIP...) và URL tải về có đuôi file gốc.
    const result = await uploadBuffer(buffer, {
      folder: "online-course/resources",
      resource_type: "raw",
      public_id: `${baseName || "file"}-${randomUUID()}${extension}`,
      overwrite: false,
    });
    await ResourceUpload.create({ url: result.secure_url, contentReview });

    return res.status(201).json({
      success: true,
      message: "Upload tài liệu thành công.",
      data: {
        name: originalName.slice(0, 255),
        type,
        url: result.secure_url,
        sizeBytes: result.bytes,
        contentReview,
      },
    });
  } catch (error) {
    return handleError(res, error);
  }
};


// POST /api/uploads/video — video bài giảng. File được upload theo chunk từ ổ đĩa tạm.
export const uploadVideo = async (req, res) => {
  const tempPath = req.file?.path;
  try {
    const result = await uploadVideoFile(tempPath, {
      folder: "online-course/videos",
      resource_type: "video",
      use_filename: false,
    });
    return res.status(201).json({
      success: true,
      message: "Upload video thành công.",
      data: {
        url: result.secure_url,
        publicId: result.public_id,
        resourceType: result.resource_type,
        format: result.format,
        durationSeconds: Math.round(result.duration || 0),
        sizeBytes: result.bytes,
      },
    });
  } catch (error) {
    return handleError(res, error);
  } finally {
    if (tempPath) {
      try { await unlink(tempPath); } catch (cleanupError) {
        if (cleanupError.code !== "ENOENT") console.error("Không thể xóa video tạm:", cleanupError);
      }
    }
  }
};
