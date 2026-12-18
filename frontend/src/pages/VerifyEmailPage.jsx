import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, KeyRound, Mail } from "lucide-react";
import { getErrorMessage } from "../api/client";
import { authApi } from "../api/services";
import Alert from "../components/Alert";
import "./AuthPages.css";

const RESEND_SECONDS = 60;

// Nhập mã OTP 6 số gửi qua email sau khi đăng ký.
export default function VerifyEmailPage() {
  const location = useLocation();
  const navigate = useNavigate();

  const [email, setEmail] = useState(location.state?.email || "");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState(
    location.state?.email
      ? "Mã xác thực 6 số đã được gửi tới email của bạn. Mã có hiệu lực 10 phút."
      : ""
  );
  const [submitting, setSubmitting] = useState(false);
  const [cooldown, setCooldown] = useState(location.state?.email ? RESEND_SECONDS : 0);
  const autoResent = useRef(false);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const resend = async () => {
    if (!email.trim()) {
      setError("Vui lòng nhập email.");
      return;
    }
    setError("");
    try {
      const result = await authApi.resendVerification(email.trim());
      setInfo(result.message);
      setCooldown(RESEND_SECONDS);
    } catch (err) {
      setError(getErrorMessage(err, "Không gửi được mã. Vui lòng thử lại."));
    }
  };

  // Đến từ trang đăng nhập (email chưa xác thực): tự gửi mã mới.
  useEffect(() => {
    if (location.state?.resend && !autoResent.current) {
      autoResent.current = true;
      resend();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!email.trim() || !/^\d{6}$/.test(code.trim())) {
      setError("Vui lòng nhập email và mã gồm 6 chữ số.");
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      await authApi.verifyEmail({ email: email.trim(), code: code.trim() });
      window.alert("Xác thực email thành công! Vui lòng đăng nhập.");
      navigate("/login", { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, "Mã xác thực không đúng."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="cgn-auth-page">
      <section className="cgn-auth-form-side">
        <div className="cgn-auth-form-container">
          <Link to="/login" className="cgn-auth-back">
            <ArrowLeft size={17} />
            Quay lại đăng nhập
          </Link>

          <div className="cgn-auth-heading">
            <span className="cgn-auth-eyebrow">XÁC THỰC EMAIL</span>
            <h1>Nhập mã OTP</h1>
            <p>Kiểm tra hộp thư (kể cả thư rác) để lấy mã 6 số.</p>
          </div>

          <form className="cgn-auth-form" onSubmit={handleSubmit} noValidate>
            <Alert>{error}</Alert>
            {info && <div className="cgn-auth-success">{info}</div>}

            <label className="cgn-auth-field">
              <span>Địa chỉ email</span>
              <div className="cgn-auth-input-wrap">
                <Mail size={19} />
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError("");
                  }}
                  required
                />
              </div>
            </label>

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
              <span>Chưa nhận được mã?</span>
              <button
                type="button"
                className="cgn-auth-link-button"
                onClick={resend}
                disabled={cooldown > 0}
              >
                {cooldown > 0 ? `Gửi lại sau ${cooldown}s` : "Gửi lại mã"}
              </button>
            </div>

            <button type="submit" className="cgn-auth-submit" disabled={submitting}>
              {submitting ? "Đang xác thực..." : "Xác thực"}
              {!submitting && <ArrowRight size={19} />}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
