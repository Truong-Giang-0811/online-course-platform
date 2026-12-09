
import { useState } from "react";
import {
  Link,
  Navigate,
  useLocation,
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
} from "lucide-react";
import { getErrorMessage } from "../api/client";
import Alert from "../components/Alert";
import { useAuth } from "../context/auth-context";
import "./AuthPages.css";

const loginPhoto =
  "https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=1300&q=85";

export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [form, setForm] = useState({
    email: "",
    password: "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!form.email.trim() || !form.password) {
      setError("Vui lòng nhập email và mật khẩu.");
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      await login(form.email.trim(), form.password);

      navigate(
        location.state?.from?.pathname || "/dashboard",
        { replace: true }
      );
    } catch (err) {
      setError(
        getErrorMessage(err, "Đăng nhập thất bại.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="cgn-auth-page">
      <div className="cgn-auth-layout">

        {/* CỘT TRÁI */}
        <aside className="cgn-auth-visual">
          <img
            className="cgn-auth-visual-image"
            src={loginPhoto}
            alt="Nhóm học viên cùng nhau học tập"
          />

          <div className="cgn-auth-visual-shade" />

          <div className="cgn-auth-visual-content">
            <span className="cgn-auth-visual-tag">
              <Sparkles size={16} />
              CHÀO MỪNG TRỞ LẠI
            </span>

            <h2>
              Tiếp tục học hỏi.
              <br />
              <em>Tiếp tục tiến xa.</em>
            </h2>

            <p>
              Đăng nhập để tiếp tục những bài học,
              khám phá kỹ năng mới và phát triển
              theo tốc độ của riêng bạn.
            </p>

            <div className="cgn-auth-visual-points">
              <span>
                <CheckCircle2 size={18} />
                Học tập linh hoạt
              </span>
              <span>
                <CheckCircle2 size={18} />
                Khám phá nhiều lĩnh vực
              </span>
              <span>
                <CheckCircle2 size={18} />
                Phát triển kỹ năng mỗi ngày
              </span>
            </div>
          </div>

          <div className="cgn-auth-visual-bottom">
            <BookOpen size={20} />
            Học hôm nay, dẫn đầu ngày mai.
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
                TÀI KHOẢN CGNDEMY
              </span>

              <h1>Đăng nhập</h1>

              <p>
                Chào mừng bạn quay trở lại.
                Tiếp tục hành trình học tập ngay hôm nay.
              </p>
            </div>

            <form
              className="cgn-auth-form"
              onSubmit={handleSubmit}
              noValidate
            >
              <Alert>{error}</Alert>

              <label className="cgn-auth-field">
                <span>Địa chỉ email</span>

                <div className="cgn-auth-input-wrap">
                  <Mail size={19} />

                  <input
                    type="email"
                    autoComplete="email"
                    placeholder="Nhập địa chỉ email"
                    value={form.email}
                    onChange={(e) => {
                      setForm({
                        ...form,
                        email: e.target.value,
                      });
                      setError("");
                    }}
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
                    autoComplete="current-password"
                    placeholder="Nhập mật khẩu"
                    value={form.password}
                    onChange={(e) => {
                      setForm({
                        ...form,
                        password: e.target.value,
                      });
                      setError("");
                    }}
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
                    aria-pressed={showPassword}
                  >
                    {showPassword
                      ? <EyeOff size={19} />
                      : <Eye size={19} />}
                  </button>
                </div>
              </label>

              <div className="cgn-auth-security">
                <ShieldCheck size={16} />
                Thông tin đăng nhập được bảo vệ
              </div>

              <button
                type="submit"
                className="cgn-auth-submit"
                disabled={submitting}
              >
                {submitting
                  ? "Đang đăng nhập..."
                  : "Đăng nhập"}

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
              Chưa có tài khoản?
              <Link to="/register">
                Đăng ký miễn phí
                <ArrowRight size={16} />
              </Link>
            </div>

            <div className="cgn-auth-footer-note">
              Bằng việc sử dụng CGNdemy, bạn đồng ý
              sử dụng nền tảng theo các quy định hiện hành.
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
