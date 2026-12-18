
import { useState } from "react";
import {
  Link,
  Navigate,
  useNavigate,
} from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Sparkles,
  UserRound,
} from "lucide-react";
import { getErrorMessage } from "../api/client";
import Alert from "../components/Alert";
import Turnstile from "../components/Turnstile";
import { captchaEnabled } from "../utils/captcha";
import { useAuth } from "../context/auth-context";
import { PASSWORD_RULES, validateRegister } from "../utils/validation";
import "./AuthPages.css";

const registerPhoto =
  "https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=1300&q=85";

export default function RegisterPage() {
  const { user, register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    fullName: "",
    email: "",
    password: "",
    confirmPassword: "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaKey, setCaptchaKey] = useState(0);

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  const update = (field) => (event) => {
    setForm((prev) => ({
      ...prev,
      [field]: event.target.value,
    }));
    setError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    const validationError = validateRegister(form);

    if (validationError) {
      setError(validationError);
      return;
    }

    if (captchaEnabled && !captchaToken) {
      setError("Vui lòng xác nhận CAPTCHA.");
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      await register(
        form.fullName.trim(),
        form.email.trim(),
        form.password,
        captchaToken
      );

      // Tài khoản mới phải nhập mã OTP gửi qua email trước khi đăng nhập.
      navigate("/verify-email", {
        replace: true,
        state: { email: form.email.trim() },
      });
    } catch (err) {
      setError(
        getErrorMessage(err, "Đăng ký thất bại.")
      );
      setCaptchaToken("");
      setCaptchaKey((key) => key + 1);
    } finally {
      setSubmitting(false);
    }
  };

  const rules = [
    ...PASSWORD_RULES.map((rule) => ({
      text: rule.text,
      valid: rule.test(form.password),
    })),
    {
      text: "Xác nhận trùng khớp",
      valid:
        form.confirmPassword.length > 0 &&
        form.password === form.confirmPassword,
    },
  ];

  return (
    <div className="cgn-auth-page">
      <div className="cgn-auth-layout">

        {/* CỘT TRÁI */}
        <aside className="cgn-auth-visual">
          <img
            className="cgn-auth-visual-image"
            src={registerPhoto}
            alt="Các học viên học tập và trao đổi"
          />

          <div className="cgn-auth-visual-shade" />

          <div className="cgn-auth-visual-content">
            <span className="cgn-auth-visual-tag">
              <Sparkles size={16} />
              CHÀO MỪNG ĐẾN VỚI CGNDEMY
            </span>

            <h2>
              Học hôm nay.
              <br />
              <em>Dẫn đầu ngày mai.</em>
            </h2>

            <p>
              Tạo tài khoản miễn phí để bắt đầu
              khám phá các khóa học và phát triển
              những kỹ năng mà bạn yêu thích.
            </p>

            <div className="cgn-auth-visual-points">
              <span>
                <CheckCircle2 size={18} />
                Khám phá các khóa học
              </span>
              <span>
                <CheckCircle2 size={18} />
                Chủ động lựa chọn nội dung
              </span>
              <span>
                <CheckCircle2 size={18} />
                Phát triển bản thân mỗi ngày
              </span>
            </div>
          </div>

          <div className="cgn-auth-visual-bottom">
            <BookOpen size={20} />
            Hành trình của bạn bắt đầu tại CGNdemy.
          </div>
        </aside>

        {/* CỘT PHẢI */}
        <section className="cgn-auth-form-side">
          <div className="cgn-auth-form-container">
            <Link to="/" className="cgn-auth-back">
              <ArrowLeft size={17} />
              Quay về trang chủ
            </Link>

            <div className="cgn-auth-heading">
              <span className="cgn-auth-eyebrow">
                BẮT ĐẦU CÙNG CGNDEMY
              </span>

              <h1>Tạo tài khoản miễn phí</h1>

              <p>
                Điền thông tin bên dưới để bắt đầu
                hành trình học tập của riêng bạn.
              </p>
            </div>

            <form
              className="cgn-auth-form"
              onSubmit={handleSubmit}
              noValidate
            >
              <Alert>{error}</Alert>

              <label className="cgn-auth-field">
                <span>Họ và tên</span>

                <div className="cgn-auth-input-wrap">
                  <UserRound size={19} />
                  <input
                    type="text"
                    autoComplete="name"
                    value={form.fullName}
                    onChange={update("fullName")}
                    placeholder="Nhập họ và tên"
                    maxLength={120}
                    required
                  />
                </div>
              </label>

              <label className="cgn-auth-field">
                <span>Địa chỉ email</span>

                <div className="cgn-auth-input-wrap">
                  <Mail size={19} />
                  <input
                    type="email"
                    autoComplete="email"
                    value={form.email}
                    onChange={update("email")}
                    placeholder="Nhập địa chỉ email"
                    required
                  />
                </div>
              </label>

              <label className="cgn-auth-field">
                <span>Mật khẩu</span>

                <div className="cgn-auth-input-wrap">
                  <LockKeyhole size={19} />
                  <input
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    value={form.password}
                    onChange={update("password")}
                    placeholder="Tạo mật khẩu"
                    required
                  />

                  <button
                    type="button"
                    className="cgn-auth-eye"
                    onClick={() =>
                      setShowPassword((prev) => !prev)
                    }
                    aria-label={
                      showPassword
                        ? "Ẩn mật khẩu"
                        : "Hiện mật khẩu"
                    }
                  >
                    {showPassword
                      ? <EyeOff size={19} />
                      : <Eye size={19} />}
                  </button>
                </div>
              </label>

              <label className="cgn-auth-field">
                <span>Xác nhận mật khẩu</span>

                <div className="cgn-auth-input-wrap">
                  <LockKeyhole size={19} />
                  <input
                    type={showConfirm ? "text" : "password"}
                    autoComplete="new-password"
                    value={form.confirmPassword}
                    onChange={update("confirmPassword")}
                    placeholder="Nhập lại mật khẩu"
                    required
                  />

                  <button
                    type="button"
                    className="cgn-auth-eye"
                    onClick={() =>
                      setShowConfirm((prev) => !prev)
                    }
                    aria-label={
                      showConfirm
                        ? "Ẩn mật khẩu xác nhận"
                        : "Hiện mật khẩu xác nhận"
                    }
                  >
                    {showConfirm
                      ? <EyeOff size={19} />
                      : <Eye size={19} />}
                  </button>
                </div>
              </label>

              <div className="cgn-auth-password-rules">
                {rules.map((rule) => (
                  <span
                    key={rule.text}
                    className={rule.valid ? "is-valid" : ""}
                  >
                    <CheckCircle2 size={14} />
                    {rule.text}
                  </span>
                ))}
              </div>

              <Turnstile
                key={captchaKey}
                onToken={setCaptchaToken}
              />

              <button
                type="submit"
                className="cgn-auth-submit"
                disabled={submitting}
              >
                {submitting
                  ? "Đang tạo tài khoản..."
                  : "Tạo tài khoản"}

                {!submitting && (
                  <ArrowRight size={19} />
                )}
              </button>
            </form>

            <div className="cgn-auth-divider">
              <span />
              <small>HOẶC</small>
              <span />
            </div>

            <div className="cgn-auth-switch">
              Đã có tài khoản?
              <Link to="/login">
                Đăng nhập
                <ArrowRight size={16} />
              </Link>
            </div>

            <div className="cgn-auth-footer-note">
              <ShieldCheck size={15} />
              Tài khoản được bảo vệ bằng mật khẩu.
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
