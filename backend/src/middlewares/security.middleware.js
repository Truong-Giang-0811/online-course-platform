import rateLimit from "express-rate-limit";

// ---------- Ghi log sự kiện bảo mật (mục 2.5) ----------
// Chỉ ghi metadata; không ghi body, header Authorization, mật khẩu hay token.
export const logSecurityEvent = (event, req, extra = {}) => {
  console.warn(
    JSON.stringify({
      time: new Date().toISOString(),
      type: "security",
      event,
      method: req.method,
      path: req.path,
      ip: req.ip,
      userId: req.user?.id,
      ...extra,
    })
  );
};

const STATUS_EVENTS = {
  401: "unauthenticated",
  403: "forbidden",
  429: "rate_limited",
};

// Ghi lại mọi phản hồi 401/403/429 (đăng nhập thất bại, truy cập trái quyền, bị chặn tần suất).
export const securityLogger = (req, res, next) => {
  res.on("finish", () => {
    const event = STATUS_EVENTS[res.statusCode];
    if (event) logSecurityEvent(event, req, { status: res.statusCode });
  });
  next();
};

// ---------- Chống NoSQL Injection (mục 2.7) ----------
// Toán tử MongoDB ($ne, $gt, $where...) và đường dẫn có dấu "." không bao giờ là key hợp lệ từ client.
const findOperatorKey = (value, depth = 0) => {
  if (depth > 20) return "<too-deep>";
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findOperatorKey(item, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (value && typeof value === "object") {
    for (const key of Object.keys(value)) {
      if (key.startsWith("$") || key.includes(".")) return key;
      const found = findOperatorKey(value[key], depth + 1);
      if (found) return found;
    }
  }
  return null;
};

// Express 5 không cho ghi đè req.query, nên từ chối request thay vì "làm sạch" ngầm.
// req.params không cần kiểm tra: Express luôn trả về chuỗi.
export const rejectMongoOperators = (req, res, next) => {
  const key = findOperatorKey(req.body) || findOperatorKey(req.query);
  if (!key) return next();

  logSecurityEvent("nosql_injection_blocked", req, { key });
  return res.status(400).json({
    success: false,
    message: "Dữ liệu gửi lên chứa ký tự hoặc toán tử không được phép.",
  });
};

// ---------- Giới hạn tần suất (mục 2.4) ----------
const tooManyRequests = (message) => ({
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { success: false, message },
});

// Giới hạn chung cho toàn bộ API, chống spam request từ một IP.
export const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 300,
  ...tooManyRequests("Bạn gửi quá nhiều yêu cầu, vui lòng thử lại sau."),
});

// Chống dò mật khẩu: tối đa 10 lần thất bại / 15 phút / IP; lần thành công không bị tính.
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  ...tooManyRequests("Bạn thử quá nhiều lần, vui lòng thử lại sau 15 phút."),
});

// ---------- Xử lý lỗi chung (mục 2.5) ----------
// Lỗi 5xx: log đầy đủ ở server, client chỉ nhận thông báo chung (không lộ stack trace).
// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, next) => {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ success: false, message: "Dữ liệu JSON không hợp lệ." });
  }
  if (err.type === "entity.too.large") {
    return res.status(413).json({ success: false, message: "Dữ liệu gửi lên quá lớn." });
  }

  const status = err.status || err.statusCode || 500;
  if (status >= 500) {
    console.error(
      JSON.stringify({
        time: new Date().toISOString(),
        type: "error",
        method: req.method,
        path: req.path,
        message: err.message,
        stack: err.stack,
      })
    );
    return res.status(500).json({ success: false, message: "Đã xảy ra lỗi máy chủ." });
  }
  return res.status(status).json({ success: false, message: err.message });
};
