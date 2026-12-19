import multer from "multer";
import path from "node:path";
import os from "node:os";
import { randomUUID } from "node:crypto";

export const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
export const MAX_FILE_SIZE = 20 * 1024 * 1024;
// Giới hạn ứng dụng; giới hạn thực tế còn phụ thuộc gói Cloudinary đang sử dụng.
export const MAX_VIDEO_SIZE = 100 * 1024 * 1024;

const IMAGE_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const VIDEO_MIME_TYPES = new Set(["video/mp4", "video/quicktime", "video/webm", "video/x-m4v", "video/x-matroska"]);
const VIDEO_EXTENSIONS = new Set([".mp4", ".mov", ".webm", ".m4v", ".mkv"]);

// Đuôi file tài liệu được phép, ánh xạ sang enum "type" của resourceSchema (lesson.model.js).
export const RESOURCE_EXTENSIONS = {
  ".pdf": "pdf",
  ".doc": "doc",
  ".docx": "docx",
  ".ppt": "ppt",
  ".pptx": "pptx",
  ".xls": "xls",
  ".xlsx": "xlsx",
  ".zip": "zip",
  ".rar": "rar",
  ".txt": "txt",
};

export const getResourceType = (fileName) =>
  RESOURCE_EXTENSIONS[path.extname(fileName || "").toLowerCase()] || null;

const createError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

export const imageFileFilter = (req, file, cb) => {
  if (!IMAGE_MIME_TYPES.has(file.mimetype)) {
    return cb(createError("Chỉ chấp nhận ảnh JPG, PNG, WEBP hoặc GIF."));
  }
  return cb(null, true);
};

export const videoFileFilter = (req, file, cb) => {
  const extension = path.extname(file.originalname || "").toLowerCase();
  if (!VIDEO_EXTENSIONS.has(extension) || !VIDEO_MIME_TYPES.has(file.mimetype)) {
    return cb(createError("Chỉ chấp nhận video MP4, MOV, WEBM, M4V hoặc MKV."));
  }
  return cb(null, true);
};

export const resourceFileFilter = (req, file, cb) => {
  if (!getResourceType(file.originalname)) {
    return cb(createError(`Chỉ chấp nhận file: ${Object.keys(RESOURCE_EXTENSIONS).join(", ")}.`));
  }
  return cb(null, true);
};

const createUploader = (fileFilter, fileSize) =>
  multer({ storage: multer.memoryStorage(), fileFilter, limits: { fileSize, files: 1 } }).single("file");

// Bọc multer để trả lỗi JSON giống các API khác thay vì lỗi mặc định của Express.
const handleMulter = (uploader, maxSize) => (req, res, next) =>
  uploader(req, res, (error) => {
    if (!error) {
      if (!req.file) {
        return res.status(400).json({ success: false, message: "Vui lòng chọn file với field \"file\"." });
      }
      return next();
    }
    if (error.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({
        success: false,
        message: `File vượt quá dung lượng cho phép (${maxSize / 1024 / 1024}MB).`,
      });
    }
    return res.status(error.statusCode || 400).json({ success: false, message: error.message });
  });

export const uploadImage = handleMulter(createUploader(imageFileFilter, MAX_IMAGE_SIZE), MAX_IMAGE_SIZE);
export const uploadResource = handleMulter(createUploader(resourceFileFilter, MAX_FILE_SIZE), MAX_FILE_SIZE);

// Video được ghi ra file tạm thay vì giữ toàn bộ trong RAM của Node.js.
const videoDiskUploader = multer({
  storage: multer.diskStorage({
    destination: os.tmpdir(),
    filename: (_req, file, cb) => cb(null, `orbitlearn-video-${randomUUID()}${path.extname(file.originalname).toLowerCase()}`),
  }),
  fileFilter: videoFileFilter,
  limits: { fileSize: MAX_VIDEO_SIZE, files: 1 },
}).single("file");

export const uploadVideo = handleMulter(videoDiskUploader, MAX_VIDEO_SIZE);

// ============================================================
// CHAT ATTACHMENTS
// ============================================================

export const MAX_CHAT_FILE_SIZE = 10 * 1024 * 1024;
export const MAX_CHAT_FILES = 5;
export const MAX_CHAT_TOTAL_SIZE = 20 * 1024 * 1024;

export const CHAT_FILE_TYPES = {
  ".jpg": ["image/jpeg"],
  ".jpeg": ["image/jpeg"],
  ".png": ["image/png"],
  ".webp": ["image/webp"],
  ".pdf": ["application/pdf"],
  ".doc": ["application/msword"],
  ".docx": ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  ".ppt": ["application/vnd.ms-powerpoint"],
  ".pptx": ["application/vnd.openxmlformats-officedocument.presentationml.presentation"],
  ".xls": ["application/vnd.ms-excel"],
  ".xlsx": ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
};

const chatFileFilter = (req, file, cb) => {
  const extension = path.extname(file.originalname || "").toLowerCase();
  const allowedTypes = CHAT_FILE_TYPES[extension];

  if (!allowedTypes || !allowedTypes.includes(file.mimetype)) {
    return cb(createError("Định dạng file đính kèm không được hỗ trợ."));
  }

  return cb(null, true);
};

const chatUploader = multer({
  storage: multer.memoryStorage(),
  fileFilter: chatFileFilter,
  limits: {
    fileSize: MAX_CHAT_FILE_SIZE,
    files: MAX_CHAT_FILES,
    fields: 1,
    fieldSize: 32 * 1024,
    parts: MAX_CHAT_FILES + 1,
  },
}).array("files", MAX_CHAT_FILES);

export const uploadChatAttachments = (req, res, next) => {
  // Tin nhắn văn bản vẫn sử dụng JSON như trước.
  if (!req.is("multipart/form-data")) {
    return next();
  }

  chatUploader(req, res, (error) => {
    if (error) {
      if (error.code === "LIMIT_FILE_SIZE") {
        return res.status(413).json({
          success: false,
          message: "Mỗi file không được vượt quá 10 MB.",
        });
      }

      if (error.code === "LIMIT_FILE_COUNT") {
        return res.status(400).json({
          success: false,
          message: "Chỉ được gửi tối đa 5 file mỗi tin nhắn.",
        });
      }

      return res.status(error.statusCode || 400).json({
        success: false,
        message: error.message || "Không thể xử lý file đính kèm.",
      });
    }

    const files = req.files || [];
    const totalSize = files.reduce((sum, file) => sum + file.size, 0);

    if (totalSize > MAX_CHAT_TOTAL_SIZE) {
      return res.status(413).json({
        success: false,
        message: "Tổng dung lượng file không được vượt quá 20 MB.",
      });
    }

    return next();
  });
};