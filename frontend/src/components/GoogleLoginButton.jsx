import { useEffect, useRef } from "react";
import { loadScript } from "../utils/loadScript";

// Nút "Tiếp tục với Google" (Google Identity Services). Không đặt VITE_GOOGLE_CLIENT_ID thì không hiện.
const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const SCRIPT_URL = "https://accounts.google.com/gsi/client";

export default function GoogleLoginButton({ onCredential, onError }) {
  const containerRef = useRef(null);
  const handlersRef = useRef({ onCredential, onError });

  useEffect(() => {
    handlersRef.current = { onCredential, onError };
  }, [onCredential, onError]);

  useEffect(() => {
    if (!CLIENT_ID) return undefined;

    let cancelled = false;

    loadScript(SCRIPT_URL)
      .then(() => {
        if (cancelled || !containerRef.current) return;
        window.google.accounts.id.initialize({
          client_id: CLIENT_ID,
          callback: (response) => handlersRef.current.onCredential?.(response.credential),
        });
        window.google.accounts.id.renderButton(containerRef.current, {
          theme: "outline",
          size: "large",
          text: "continue_with",
          locale: "vi",
          width: Math.min(containerRef.current.offsetWidth || 360, 400),
        });
      })
      .catch(() => handlersRef.current.onError?.("Không tải được đăng nhập Google."));

    return () => {
      cancelled = true;
    };
  }, []);

  if (!CLIENT_ID) return null;

  return <div ref={containerRef} className="cgn-auth-google" />;
}
