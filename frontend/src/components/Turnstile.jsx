import { useEffect, useRef } from "react";
import { loadScript } from "../utils/loadScript";

// Cloudflare Turnstile (CAPTCHA). Không đặt VITE_TURNSTILE_SITE_KEY thì không hiện gì.
const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY;
const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";



// Token chỉ dùng được 1 lần: sau mỗi lần gửi thất bại, đổi prop `key` để widget tạo token mới.
export default function Turnstile({ onToken }) {
  const containerRef = useRef(null);
  const onTokenRef = useRef(onToken);

  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    if (!SITE_KEY) return undefined;

    let widgetId;
    let cancelled = false;
    const emit = (token) => onTokenRef.current?.(token);

    loadScript(SCRIPT_URL)
      .then(() => {
        if (cancelled || !containerRef.current) return;
        widgetId = window.turnstile.render(containerRef.current, {
          sitekey: SITE_KEY,
          language: "vi",
          callback: emit,
          "expired-callback": () => emit(""),
          "error-callback": () => emit(""),
        });
      })
      .catch(() => emit(""));

    return () => {
      cancelled = true;
      if (widgetId !== undefined) window.turnstile?.remove(widgetId);
    };
  }, []);

  if (!SITE_KEY) return null;

  return <div ref={containerRef} className="cgn-auth-captcha" />;
}
