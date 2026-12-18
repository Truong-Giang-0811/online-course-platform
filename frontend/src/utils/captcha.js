// Có đặt site key Turnstile thì các form bắt buộc CAPTCHA.
export const captchaEnabled = Boolean(import.meta.env.VITE_TURNSTILE_SITE_KEY);
