import { logSecurityEvent } from "./security.middleware.js";

// Cloudflare Turnstile: client gửi captchaToken trong body, server hỏi lại Cloudflare token có hợp lệ không.
const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export const verifyCaptcha = async (req, res, next) => {
  const secret = process.env.TURNSTILE_SECRET_KEY;

  // shortcut: chưa đặt TURNSTILE_SECRET_KEY thì bỏ qua CAPTCHA để chạy thử; khi demo/triển khai phải đặt key.
  if (!secret) return next();

  const token = req.body?.captchaToken;
  if (typeof token !== "string" || !token || token.length > 2048) {
    return res.status(400).json({ success: false, message: "Vui lòng xác nhận CAPTCHA." });
  }

  try {
    const response = await fetch(VERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret, response: token, remoteip: req.ip || "" }),
      signal: AbortSignal.timeout(8000),
    });
    const result = await response.json();

    if (!result.success) {
      logSecurityEvent("captcha_failed", req,{ errors: result["error-codes"] });
      return res.status(400).json({ success: false, message: "CAPTCHA không hợp lệ hoặc đã hết hạn. Vui lòng thử lại." });
    }

    return next();
  } catch (error) {
    console.error("[Captcha] Không kiểm tra được Turnstile:", error.message);
    return res.status(503).json({ success: false, message: "Không kiểm tra được CAPTCHA. Vui lòng thử lại sau." });
  }
};
