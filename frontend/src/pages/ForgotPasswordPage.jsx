import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, KeyRound, LockKeyhole, Mail } from "lucide-react";
import { getErrorMessage } from "../api/client";
import { authApi } from "../api/services";
import Alert from "../components/Alert";
import Turnstile from "../components/Turnstile";
import { captchaEnabled } from "../utils/captcha";
import { PASSWORD_RULES, getPasswordError } from "../utils/validation";
import "./AuthPages.css";

const RESEND_SECONDS = 60;

// Quên mật khẩu: 1) nhập email -> 2) nhập mã OTP -> 3) tạo mật khẩu mới.
export default function ForgotPasswordPage() {
  const navigate = useNavigate();

  const [step, setStep] = useState("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaKey, setCaptchaKey] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const run = async (action) => {
    setSubmitting(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(getErrorMessage(err, "Đã xảy ra lỗi. Vui lòng thử lại."));
    } finally {
      setSubmitting(false);
    }
  };

  const sendCode = (event) => {
    event?.preventDefault();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Email không hợp lệ.");
      return;
    }
    if (captchaEnabled && !captchaToken) {
      setError("Vui lòng xác nhận CAPTCHA.");
      return;
    }

    run(async () => {
      try {
        const result = await authApi.forgotPassword({ email: email.trim(), captchaToken });
        setInfo(result.message);
        setCooldown(RESEND_SECONDS);
        setStep("code");
      } finally {
        setCaptchaToken("");
        setCaptchaKey((key) => key + 1);
      }
    });
  };

  const checkCode = (event) => {
    event.preventDefault();

    if (!/^\d{6}$/.test(code.trim())) {
      setError("Mã gồm 6 chữ số.");
      return;
    }

    run(async () => {
      await authApi.verifyResetCode({ email: email.trim(), code: code.trim() });
      setInfo("");
      setStep("password");
    });
  };

  const savePassword = (event) => {
    event.preventDefault();

    const passwordError = getPasswordError(password);
    if (passwordError) {
      setError(passwordError);
      return;
    }
    if (password !== confirmPassword) {
      setError("Mật khẩu xác nhận không khớp.");
      return;
    }

    run(async () => {
      await authApi.resetPassword({ email: email.trim(), code: code.trim(), newPassword: password });
      window.alert("Đặt lại mật khẩu thành công! Vui lòng đăng nhập bằng mật khẩu mới.");
      navigate("/login", { replace: true });
    });
  };

  const passwordInput = (value, setValue, placeholder) => (
    <div className="cgn-auth-input-wrap">
      <LockKeyhole size={19} />
      <input
        type={showPassword ? "text" : "password"}
        autoComplete="new-password"
        placeholder={placeholder}
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          setError("");
        }}
        required
      />
      <button
        type="button"
        className="cgn-auth-eye"
        onClick={() => setShowPassword((prev) => !prev)}
        aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
        aria-pressed={showPassword}
      >
        {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
      </button>
    </div>
  );

  return (
    <div className="cgn-auth-page">
      <section className="cgn-auth-form-side">
        <div className="cgn-auth-form-container">
          <Link to="/login" className="cgn-auth-back">
            <ArrowLeft size={17} />
            Quay lại đăng nhập
          </Link>

          <div className="cgn-auth-heading">
            <span className="cgn-auth-eyebrow">QUÊN MẬT KHẨU</span>
            <h1>
              {step === "email" && "Nhập email của bạn"}
              {step === "code" && "Nhập mã xác thực"}
              {step === "password" && "Tạo mật khẩu mới"}
            </h1>
            <p>
              {step === "email" && "Chúng tôi sẽ gửi mã 6 số tới email để xác minh bạn là chủ tài khoản."}
              {step === "code" && `Mã đã được gửi tới ${email.trim()} (hiệu lực 10 phút).`}
              {step === "password" && "Mật khẩu mới sẽ đăng xuất tài khoản khỏi mọi thiết bị khác."}
            </p>
          </div>

          {step === "email" && (
            <form className="cgn-auth-form" onSubmit={sendCode} noValidate>
              <Alert>{error}</Alert>
              <label className="cgn-auth-field">
                <span>Địa chỉ email</span>
                <div className="cgn-auth-input-wrap">
                  <Mail size={19} />
                  <input
                    type="email"
                    autoComplete="email"
                    placeholder="Nhập địa chỉ email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setError("");
                    }}
                    required
                  />
                </div>
              </label>
              <Turnstile key={captchaKey} onToken={setCaptchaToken} />
              <button type="submit" className="cgn-auth-submit" disabled={submitting}>
                {submitting ? "Đang gửi..." : "Gửi mã"}
                {!submitting && <ArrowRight size={19} />}
              </button>
            </form>
          )}

          {step === "code" && (
            <form className="cgn-auth-form" onSubmit={checkCode} noValidate>
              <Alert>{error}</Alert>
              {info && <div className="cgn-auth-success">{info}</div>}
              <label className="cgn-auth-field">
                <span>Mã xác thực</span>
                <div className="cgn-auth-input-wrap">
                  <KeyRound size={19} />
                  <input
                    className="cgn-auth-otp-input"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="000000"
                    autoFocus
                    value={code}
                    onChange={(e) => {
                      setCode(e.target.value.replace(/\D/g, ""));
                      setError("");
                    }}
                    required
                  />
                </div>
              </label>
              <div className="cgn-auth-link-row">
                <button
                  type="button"
                  className="cgn-auth-link-button"
                  onClick={() => {
                    setStep("email");
                    setCode("");
                    setError("");
                  }}
                >
                  Đổi email
                </button>
                <button
                  type="button"
                  className="cgn-auth-link-button"
                  disabled={cooldown > 0}
                  onClick={() => setStep("email")}
                >
                  {cooldown > 0 ? `Gửi lại sau ${cooldown}s` : "Gửi lại mã"}
                </button>
              </div>
              <button type="submit" className="cgn-auth-submit" disabled={submitting}>
                {submitting ? "Đang kiểm tra..." : "Tiếp tục"}
                {!submitting && <ArrowRight size={19} />}
              </button>
            </form>
          )}

          {step === "password" && (
            <form className="cgn-auth-form" onSubmit={savePassword} noValidate>
              <Alert>{error}</Alert>
              <label className="cgn-auth-field">
                <span>Mật khẩu mới</span>
                {passwordInput(password, setPassword, "Nhập mật khẩu mới")}
              </label>
              <label className="cgn-auth-field">
                <span>Xác nhận mật khẩu</span>
                {passwordInput(confirmPassword, setConfirmPassword, "Nhập lại mật khẩu mới")}
              </label>
              <div className="cgn-auth-password-rules">
                {PASSWORD_RULES.map((rule) => (
                  <span key={rule.text} className={rule.test(password) ? "is-valid" : ""}>
                    <CheckCircle2 size={14} />
                    {rule.text}
                  </span>
                ))}
              </div>
              <button type="submit" className="cgn-auth-submit" disabled={submitting}>
                {submitting ? "Đang lưu..." : "Đặt lại mật khẩu"}
                {!submitting && <ArrowRight size={19} />}
              </button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
