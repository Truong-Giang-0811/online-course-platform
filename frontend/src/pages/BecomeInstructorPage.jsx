
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/auth-context";
import { getErrorMessage } from "../api/client";
import { getPasswordError } from "../utils/validation";
import Turnstile from "../components/Turnstile";
import { captchaEnabled } from "../utils/captcha";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Clock3,
  DollarSign,
  Eye,
  EyeOff,
  Facebook,
  GraduationCap,
  HeartHandshake,
  Laptop,
  Lightbulb,
  Mail,
  Menu,
  PlayCircle,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
  Video,
  X,
  Youtube,
} from "lucide-react";

import "./BecomeInstructorPage.css";

const photo = (id, w = 1200) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=85`;

const benefits = [
  {
    icon: Users,
    title: "Chia sẻ kiến thức",
    description:
      "Đưa chuyên môn và kinh nghiệm của bạn đến với những người muốn học hỏi và phát triển.",
  },
  {
    icon: DollarSign,
    title: "Cơ hội tạo thu nhập",
    description:
      "Phát triển khóa học trả phí và khai thác giá trị chuyên môn theo chính sách hợp tác.",
  },
  {
    icon: Clock3,
    title: "Thời gian linh hoạt",
    description:
      "Chủ động kế hoạch xây dựng bài giảng và cập nhật nội dung khóa học.",
  },
  {
    icon: TrendingUp,
    title: "Phát triển thương hiệu",
    description:
      "Xây dựng hồ sơ giảng viên và tạo dấu ấn riêng trong lĩnh vực chuyên môn.",
  },
  {
    icon: Video,
    title: "Nội dung đa dạng",
    description:
      "Tổ chức kiến thức thành các chương, bài giảng, video và tài liệu học tập.",
  },
  {
    icon: HeartHandshake,
    title: "Cùng nhau phát triển",
    description:
      "Đồng hành xây dựng những khóa học có giá trị dành cho cộng đồng.",
  },
];

const process = [
  {
    number: "01",
    title: "Đăng ký tài khoản",
    description:
      "Cung cấp thông tin cá nhân, chuyên môn và tạo tài khoản giảng viên.",
  },
  {
    number: "02",
    title: "Bắt đầu giảng dạy",
    description:
      "Đăng nhập và truy cập không gian quản lý dành cho giảng viên.",
  },
  {
    number: "03",
    title: "Xây dựng khóa học",
    description:
      "Tạo chương trình, bài giảng, video và tài liệu học tập.",
  },
  {
    number: "04",
    title: "Xuất bản khóa học",
    description:
      "Hoàn thiện nội dung và thực hiện quy trình xuất bản của hệ thống.",
  },
];

const faqs = [
  {
    question: "Tôi có cần kinh nghiệm giảng dạy trước đây không?",
    answer:
      "Không bắt buộc phải có kinh nghiệm giảng dạy lâu năm. Bạn nên có kiến thức chuyên môn và khả năng truyền đạt phù hợp với chủ đề khóa học.",
  },
  {
    question: "Tôi có thể tự lựa chọn chủ đề khóa học không?",
    answer:
      "Có. Bạn có thể lựa chọn lĩnh vực phù hợp với chuyên môn và xây dựng các khóa học theo định hướng của mình.",
  },
  {
    question: "Tôi có thể tạo nhiều khóa học không?",
    answer:
      "Có. Sau khi đăng ký tài khoản giảng viên, bạn có thể sử dụng các chức năng quản lý khóa học mà hệ thống cung cấp cho vai trò giảng viên.",
  },
  {
    question: "Thu nhập của giảng viên được tính như thế nào?",
    answer:
      "Doanh thu và tỷ lệ chia sẻ được xác định theo chính sách hợp tác của nền tảng. CGNdemy không cam kết một mức thu nhập cố định.",
  },
  {
    question: "Đăng ký giảng viên có cần Admin xét duyệt không?",
    answer:
      "Không. Nếu thông tin đăng ký hợp lệ và email chưa được sử dụng, tài khoản giảng viên sẽ được tạo ngay mà không phải chờ Admin xét duyệt.",
  },
  {
    question: "Sau khi đăng ký thành công, tôi cần làm gì?",
    answer:
      "Bạn sẽ được đăng nhập và chuyển đến Dashboard giảng viên. Tại đây, bạn có thể bắt đầu tạo và quản lý các khóa học.",
  },
  {
    question: "Tôi đã có tài khoản học viên thì có đăng ký lại được không?",
    answer:
      "Mỗi email chỉ được sử dụng cho một tài khoản. Nếu email đã tồn tại, hệ thống sẽ thông báo để tránh tạo tài khoản trùng.",
  },
];

const emptyForm = {
  fullName: "",
  email: "",
  phone: "",
  password: "",
  confirmPassword: "",
  specialty: "",
  experience: "",
  courseTitle: "",
  introduction: "",
  accepted: false,
};

export default function BecomeInstructorPage() {
  const navigate = useNavigate();
  const { user, registerInstructor } = useAuth();

  const [menuOpen, setMenuOpen] = useState(false);
  const [activeFaq, setActiveFaq] = useState(0);
  const [form, setForm] = useState(emptyForm);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] =
    useState(false);

  const [registerError, setRegisterError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaKey, setCaptchaKey] = useState(0);

  const setField = (field, value) => {
    setForm((old) => ({
      ...old,
      [field]: value,
    }));

    if (registerError) {
      setRegisterError("");
    }
  };

  const goToForm = () => {
    document
      .getElementById("instructor-application")
      ?.scrollIntoView({ behavior: "smooth" });

    setMenuOpen(false);
  };

  const submitForm = async (event) => {
    event.preventDefault();

    if (submitting) return;

    setRegisterError("");

    if (user) {
      setRegisterError(
        "Bạn đang đăng nhập bằng tài khoản khác. Vui lòng đăng xuất trước khi tạo tài khoản giảng viên mới."
      );
      return;
    }

    const fullName = form.fullName.trim();
    const email = form.email.trim();
    const phone = form.phone.trim();
    const experience = form.experience.trim();
    const courseTitle = form.courseTitle.trim();
    const introduction = form.introduction.trim();

    if (fullName.length < 2 || fullName.length > 120) {
      setRegisterError(
        "Họ tên phải có từ 2 đến 120 ký tự."
      );
      return;
    }

    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      email.length > 254
    ) {
      setRegisterError("Địa chỉ email không hợp lệ.");
      return;
    }

    const normalizedPhone = phone.replace(/[\s.-]/g, "");

    if (!/^\+?[0-9]{9,15}$/.test(normalizedPhone)) {
      setRegisterError(
        "Số điện thoại phải có từ 9 đến 15 chữ số."
      );
      return;
    }

    const passwordError = getPasswordError(form.password);
    if (passwordError) {
      setRegisterError(passwordError);
      return;
    }

    if (form.password !== form.confirmPassword) {
      setRegisterError(
        "Mật khẩu xác nhận không khớp."
      );
      return;
    }

    if (!form.specialty) {
      setRegisterError(
        "Vui lòng lựa chọn lĩnh vực chuyên môn."
      );
      return;
    }

    if (!experience) {
      setRegisterError(
        "Vui lòng lựa chọn mức kinh nghiệm."
      );
      return;
    }

    if (!courseTitle || courseTitle.length > 180) {
      setRegisterError(
        "Tên khóa học dự kiến phải có từ 1 đến 180 ký tự."
      );
      return;
    }

    if (introduction.length > 5000) {
      setRegisterError(
        "Giới thiệu bản thân không được vượt quá 5000 ký tự."
      );
      return;
    }

    if (!form.accepted) {
      setRegisterError(
        "Vui lòng xác nhận thông tin đăng ký."
      );
      return;
    }

    if (captchaEnabled && !captchaToken) {
      setRegisterError("Vui lòng xác nhận CAPTCHA.");
      return;
    }

    if (typeof registerInstructor !== "function") {
      setRegisterError(
        "Chức năng đăng ký giảng viên chưa được kết nối với hệ thống xác thực."
      );
      return;
    }

    setSubmitting(true);

    try {
      const registeredUser = await registerInstructor({
        fullName,
        email,
        password: form.password,
        phone: normalizedPhone,
        topic: form.specialty,
        experience,
        courseIdea: courseTitle,
        introduction,
        captchaToken,
      });

      if (registeredUser?.role !== "instructor") {
        throw new Error(
          "Hệ thống không trả về tài khoản giảng viên hợp lệ."
        );
      }

      // Tài khoản mới phải nhập mã OTP gửi qua email trước khi đăng nhập.
      navigate("/verify-email", {
        replace: true,
        state: { email },
      });
    } catch (error) {
      setRegisterError(
        getErrorMessage(
          error,
          "Đăng ký giảng viên thất bại. Vui lòng thử lại."
        )
      );
      setCaptchaToken("");
      setCaptchaKey((key) => key + 1);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="instructor-page">
      {/* ================= HEADER ================= */}
      <header className="ins-header">
        <div className="ins-header-inner">
          <Link to="/" className="ins-logo">
            <span className="ins-logo-icon">
              <GraduationCap size={25} />
            </span>
            <span>
              CGN<span>demy</span>
            </span>
          </Link>

          <nav className={`ins-nav ${menuOpen ? "open" : ""}`}>
            <a
              href="#instructor-benefits"
              onClick={() => setMenuOpen(false)}
            >
              Quyền lợi
            </a>

            <a
              href="#instructor-income"
              onClick={() => setMenuOpen(false)}
            >
              Cơ hội thu nhập
            </a>

            <a
              href="#instructor-process"
              onClick={() => setMenuOpen(false)}
            >
              Quy trình
            </a>

            <a
              href="#instructor-faq"
              onClick={() => setMenuOpen(false)}
            >
              Giải đáp
            </a>
          </nav>

          <div className="ins-header-actions">
            <Link to="/" className="ins-home-link">
              Trang chủ
            </Link>

            <button
              type="button"
              className="ins-btn ins-btn-dark"
              onClick={goToForm}
            >
              Đăng ký giảng viên
              <ArrowUpRight size={17} />
            </button>
          </div>

          <button
            type="button"
            className="ins-menu-toggle"
            onClick={() => setMenuOpen((value) => !value)}
            aria-label="Mở menu"
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </header>

      <main>
        {/* ================= HERO ================= */}
        <section className="ins-hero">
          <div className="ins-hero-container">
            <div className="ins-hero-content">
              <span className="ins-eyebrow ins-eyebrow-light">
                <Sparkles size={16} />
                TRỞ THÀNH GIẢNG VIÊN CGNDEMY
              </span>

              <h1>
                Chia sẻ kiến thức.
                <br />
                <em>Lan tỏa cảm hứng.</em>
              </h1>

              <p>
                Bạn có chuyên môn và đam mê giảng dạy?
                Hãy biến kinh nghiệm thành những khóa
                học chất lượng, mở rộng cơ hội và cùng
                CGNdemy truyền cảm hứng học tập đến
                nhiều người hơn.
              </p>

              <div className="ins-hero-actions">
                <button
                  type="button"
                  className="ins-btn ins-btn-neon"
                  onClick={goToForm}
                >
                  Bắt đầu giảng dạy
                  <ArrowRight size={19} />
                </button>

                <a
                  href="#instructor-benefits"
                  className="ins-btn ins-btn-outline"
                >
                  Khám phá quyền lợi
                  <ArrowUpRight size={18} />
                </a>
              </div>

              <div className="ins-hero-checks">
                <span>
                  <CheckCircle2 size={17} />
                  Chủ động nội dung
                </span>

                <span>
                  <CheckCircle2 size={17} />
                  Phát triển chuyên môn
                </span>

                <span>
                  <CheckCircle2 size={17} />
                  Đăng ký nhanh chóng
                </span>
              </div>
            </div>

            <div className="ins-hero-photo">
              <img
                src={photo(
                  "photo-1524178232363-1fb2b075b655",
                  1400
                )}
                alt="Giảng viên chia sẻ kiến thức trong lớp học"
              />

              <div className="ins-hero-float">
                <span>
                  <PlayCircle size={25} />
                </span>

                <div>
                  <strong>
                    Kiến thức của bạn có giá trị
                  </strong>
                  <small>
                    Hãy tạo nên khóa học của riêng mình
                  </small>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ================= TRUST STRIP ================= */}
        <section className="ins-trust">
          <div>
            <ShieldCheck size={21} />
            Nền tảng học tập trực tuyến
          </div>

          <div>
            <BookOpen size={21} />
            Quản lý bài học có cấu trúc
          </div>

          <div>
            <HeartHandshake size={21} />
            Cùng phát triển tri thức
          </div>
        </section>

        {/* ================= BENEFITS ================= */}
        <section
          className="ins-section"
          id="instructor-benefits"
        >
          <div className="ins-heading ins-heading-center">
            <span className="ins-eyebrow">
              QUYỀN LỢI GIẢNG VIÊN
            </span>

            <h2>
              Khám phá cơ hội khi đồng hành
              <em> cùng CGNdemy.</em>
            </h2>

            <p>
              Không chỉ chia sẻ kiến thức, bạn còn
              có thể xây dựng những sản phẩm giáo
              dục mang dấu ấn riêng.
            </p>
          </div>

          <div className="ins-benefit-grid">
            {benefits.map((benefit, index) => {
              const Icon = benefit.icon;

              return (
                <article
                  className="ins-benefit-card"
                  key={benefit.title}
                >
                  <span
                    className={`ins-benefit-icon ins-color-${index}`}
                  >
                    <Icon size={27} />
                  </span>

                  <span className="ins-benefit-number">
                    {String(index + 1).padStart(2, "0")}
                  </span>

                  <h3>{benefit.title}</h3>
                  <p>{benefit.description}</p>
                </article>
              );
            })}
          </div>
        </section>

        {/* ================= HOW IT WORKS ================= */}
        <section className="ins-create-section">
          <div className="ins-create-inner">
            <div className="ins-create-image">
              <img
                src={photo(
                  "photo-1434030216411-0b793f4b4173",
                  1100
                )}
                alt="Chuẩn bị nội dung và tài liệu khóa học"
                loading="lazy"
              />

              <div className="ins-image-note">
                <Video size={23} />

                <div>
                  <strong>
                    Biến ý tưởng thành bài học
                  </strong>
                  <small>
                    Xây dựng khóa học theo chuyên môn
                  </small>
                </div>
              </div>
            </div>

            <div className="ins-create-text">
              <span className="ins-eyebrow">
                TẠO KHÓA HỌC CỦA BẠN
              </span>

              <h2>
                Tập trung vào chuyên môn.
                <em>
                  {" "}
                  Xây dựng bài giảng theo cách của bạn.
                </em>
              </h2>

              <p>
                Từ một ý tưởng ban đầu, hãy phát triển
                nội dung thành khóa học có mục tiêu,
                chương trình và bài giảng rõ ràng.
              </p>

              <div className="ins-create-list">
                <div>
                  <span>
                    <Lightbulb size={21} />
                  </span>

                  <div>
                    <strong>
                      Lựa chọn chủ đề
                    </strong>
                    <p>
                      Giảng dạy những điều bạn hiểu rõ nhất.
                    </p>
                  </div>
                </div>

                <div>
                  <span>
                    <BookOpen size={21} />
                  </span>

                  <div>
                    <strong>
                      Xây dựng chương trình
                    </strong>
                    <p>
                      Chia nội dung thành chương và bài học.
                    </p>
                  </div>
                </div>

                <div>
                  <span>
                    <Laptop size={21} />
                  </span>

                  <div>
                    <strong>
                      Chuẩn bị nội dung
                    </strong>
                    <p>
                      Kết hợp video, tài liệu và ví dụ thực hành.
                    </p>
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="ins-btn ins-btn-dark"
                onClick={goToForm}
              >
                Đăng ký giảng viên
                <ArrowRight size={18} />
              </button>
            </div>
          </div>
        </section>

        {/* ================= INCOME ================= */}
        <section
          className="ins-section"
          id="instructor-income"
        >
          <div className="ins-income">
            <div className="ins-income-content">
              <span className="ins-eyebrow ins-eyebrow-light">
                CƠ HỘI PHÁT TRIỂN
              </span>

              <h2>
                Biến chuyên môn thành
                <em> cơ hội thu nhập.</em>
              </h2>

              <p>
                Khóa học trực tuyến là một cách
                để bạn chia sẻ kiến thức và phát
                triển nguồn thu từ nội dung giáo dục.
              </p>

              <div className="ins-income-checks">
                <span>
                  <CheckCircle2 size={17} />
                  Đề xuất khóa học trả phí
                </span>

                <span>
                  <CheckCircle2 size={17} />
                  Phát triển thương hiệu cá nhân
                </span>

                <span>
                  <CheckCircle2 size={17} />
                  Mở rộng cơ hội hợp tác
                </span>
              </div>

              <small>
                Cơ chế chia sẻ doanh thu và điều kiện
                thanh toán sẽ được xác định trong chính
                sách hợp tác chính thức.
              </small>
            </div>

            <div className="ins-income-visual">
              <div className="ins-income-circle">
                <DollarSign size={66} />
              </div>

              <div className="ins-income-card">
                <TrendingUp size={24} />
                <strong>
                  Giá trị từ tri thức
                </strong>
                <span>
                  Khám phá cơ hội cùng CGNdemy
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* ================= PROCESS ================= */}
        <section
          className="ins-section"
          id="instructor-process"
        >
          <div className="ins-heading ins-heading-center">
            <span className="ins-eyebrow">
              HÀNH TRÌNH GIẢNG DẠY
            </span>

            <h2>
              Bắt đầu chỉ với <em>4 bước</em>
            </h2>

            <p>
              Tạo tài khoản, bắt đầu xây dựng nội dung
              và phát triển khóa học trên CGNdemy.
            </p>
          </div>

          <div className="ins-process-grid">
            {process.map((step) => (
              <article
                className="ins-process-card"
                key={step.number}
              >
                <span>{step.number}</span>
                <h3>{step.title}</h3>
                <p>{step.description}</p>
              </article>
            ))}
          </div>
        </section>

        {/* ================= CTA ================= */}
        <section className="ins-mid-cta">
          <div className="ins-mid-inner">
            <div>
              <span className="ins-eyebrow ins-eyebrow-light">
                SẴN SÀNG BẮT ĐẦU?
              </span>

              <h2>
                Mỗi người đều có
                <em> điều đáng để chia sẻ.</em>
              </h2>

              <p>
                Tạo tài khoản giảng viên và bắt đầu
                phát triển khóa học của riêng bạn.
              </p>
            </div>

            <button
              type="button"
              className="ins-btn ins-btn-neon"
              onClick={goToForm}
            >
              Đăng ký ngay
              <ArrowRight size={18} />
            </button>
          </div>
        </section>

        {/* ================= APPLICATION ================= */}
        <section
          className="ins-section ins-application"
          id="instructor-application"
        >
          <div className="ins-application-layout">
            <div className="ins-application-intro">
              <span className="ins-eyebrow">
                ĐĂNG KÝ GIẢNG VIÊN
              </span>

              <h2>
                Bắt đầu hành trình
                <em> cùng CGNdemy.</em>
              </h2>

              <p>
                Điền thông tin cá nhân, chuyên môn
                và tạo mật khẩu để đăng ký tài khoản
                giảng viên.
              </p>

              <img
                src={photo(
                  "photo-1556761175-b413da4baf72",
                  900
                )}
                alt="Nhóm chuyên gia trao đổi công việc"
                loading="lazy"
              />

              <div className="ins-application-note">
                <Mail size={23} />

                <div>
                  <strong>
                    Đăng ký trực tiếp
                  </strong>

                  <span>
                    Thông tin hợp lệ sẽ được gửi đến
                    hệ thống để tạo tài khoản giảng viên.
                    Không cần chờ Admin xét duyệt.
                  </span>
                </div>
              </div>
            </div>

            <div className="ins-form-card">
              <div className="ins-form-title">
                <span>
                  <GraduationCap size={25} />
                </span>

                <div>
                  <h3>
                    Đăng ký trở thành giảng viên
                  </h3>

                  <p>
                    Tạo tài khoản để bắt đầu xây dựng khóa học.
                  </p>
                </div>
              </div>

              <form onSubmit={submitForm}>
                {/* HỌ TÊN & ĐIỆN THOẠI */}
                <div className="ins-form-row">
                  <label>
                    Họ và tên *
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={120}
                      autoComplete="name"
                      value={form.fullName}
                      onChange={(e) =>
                        setField("fullName", e.target.value)
                      }
                      placeholder="Nhập họ và tên"
                    />
                  </label>

                  <label>
                    Số điện thoại *
                    <input
                      type="tel"
                      required
                      autoComplete="tel"
                      value={form.phone}
                      onChange={(e) =>
                        setField("phone", e.target.value)
                      }
                      placeholder="Nhập số điện thoại"
                    />
                  </label>
                </div>

                {/* EMAIL */}
                <label>
                  Email *
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={form.email}
                    onChange={(e) =>
                      setField("email", e.target.value)
                    }
                    placeholder="example@email.com"
                  />
                </label>

                {/* MẬT KHẨU */}
                <div className="ins-form-row">
                  <label>
                    Mật khẩu *
                    <span
                      style={{
                        position: "relative",
                        display: "block",
                        width: "100%",
                      }}
                    >
                      <input
                        type={
                          showPassword
                            ? "text"
                            : "password"
                        }
                        required
                        minLength={12}
                        maxLength={72}
                        autoComplete="new-password"
                        value={form.password}
                        onChange={(e) =>
                          setField(
                            "password",
                            e.target.value
                          )
                        }
                        placeholder="Tạo mật khẩu"
                        style={{
                          width: "100%",
                          paddingRight: 44,
                        }}
                      />

                      <button
                        type="button"
                        onClick={() =>
                          setShowPassword((old) => !old)
                        }
                        aria-label={
                          showPassword
                            ? "Ẩn mật khẩu"
                            : "Hiện mật khẩu"
                        }
                        aria-pressed={showPassword}
                        style={{
                          position: "absolute",
                          right: 8,
                          top: "50%",
                          transform: "translateY(-50%)",
                          display: "grid",
                          placeItems: "center",
                          width: 32,
                          height: 32,
                          border: "none",
                          borderRadius: 6,
                          background: "transparent",
                          color: "#668574",
                          cursor: "pointer",
                          padding: 0,
                        }}
                      >
                        {showPassword ? (
                          <EyeOff size={18} />
                        ) : (
                          <Eye size={18} />
                        )}
                      </button>
                    </span>
                  </label>

                  <label>
                    Xác nhận mật khẩu *
                    <span
                      style={{
                        position: "relative",
                        display: "block",
                        width: "100%",
                      }}
                    >
                      <input
                        type={
                          showConfirmPassword
                            ? "text"
                            : "password"
                        }
                        required
                        minLength={12}
                        maxLength={72}
                        autoComplete="new-password"
                        value={form.confirmPassword}
                        onChange={(e) =>
                          setField(
                            "confirmPassword",
                            e.target.value
                          )
                        }
                        placeholder="Nhập lại mật khẩu"
                        style={{
                          width: "100%",
                          paddingRight: 44,
                        }}
                      />

                      <button
                        type="button"
                        onClick={() =>
                          setShowConfirmPassword(
                            (old) => !old
                          )
                        }
                        aria-label={
                          showConfirmPassword
                            ? "Ẩn mật khẩu xác nhận"
                            : "Hiện mật khẩu xác nhận"
                        }
                        aria-pressed={showConfirmPassword}
                        style={{
                          position: "absolute",
                          right: 8,
                          top: "50%",
                          transform: "translateY(-50%)",
                          display: "grid",
                          placeItems: "center",
                          width: 32,
                          height: 32,
                          border: "none",
                          borderRadius: 6,
                          background: "transparent",
                          color: "#668574",
                          cursor: "pointer",
                          padding: 0,
                        }}
                      >
                        {showConfirmPassword ? (
                          <EyeOff size={18} />
                        ) : (
                          <Eye size={18} />
                        )}
                      </button>
                    </span>
                  </label>
                </div>

                {/* LĨNH VỰC & KINH NGHIỆM */}
                <div className="ins-form-row">
                  <label>
                    Lĩnh vực chuyên môn *
                    <select
                      required
                      value={form.specialty}
                      onChange={(e) =>
                        setField(
                          "specialty",
                          e.target.value
                        )
                      }
                    >
                      <option value="">
                        Chọn lĩnh vực
                      </option>

                      <option value="Lập trình & Công nghệ">
                        Lập trình & Công nghệ
                      </option>

                      <option value="Trí tuệ nhân tạo">
                        Trí tuệ nhân tạo
                      </option>

                      <option value="Thiết kế">
                        Thiết kế
                      </option>

                      <option value="Kinh doanh & Marketing">
                        Kinh doanh & Marketing
                      </option>

                      <option value="Ngoại ngữ">
                        Ngoại ngữ
                      </option>

                      <option value="Kỹ năng mềm">
                        Kỹ năng mềm
                      </option>

                      <option value="Khác">
                        Khác
                      </option>
                    </select>
                  </label>

                  <label>
                    Kinh nghiệm *
                    <select
                      required
                      value={form.experience}
                      onChange={(e) =>
                        setField(
                          "experience",
                          e.target.value
                        )
                      }
                    >
                      <option value="">
                        Chọn kinh nghiệm
                      </option>
                      <option value="Dưới 1 năm">
                        Dưới 1 năm
                      </option>
                      <option value="1 - 3 năm">
                        1 - 3 năm
                      </option>
                      <option value="3 - 5 năm">
                        3 - 5 năm
                      </option>
                      <option value="Trên 5 năm">
                        Trên 5 năm
                      </option>
                    </select>
                  </label>
                </div>

                {/* KHÓA HỌC DỰ KIẾN */}
                <label>
                  Tên khóa học dự kiến *
                  <input
                    type="text"
                    required
                    maxLength={180}
                    value={form.courseTitle}
                    onChange={(e) =>
                      setField(
                        "courseTitle",
                        e.target.value
                      )
                    }
                    placeholder="Ví dụ: Lập trình ReactJS từ cơ bản"
                  />
                </label>

                {/* GIỚI THIỆU */}
                <label>
                  Giới thiệu về bản thân
                  <textarea
                    rows={5}
                    maxLength={5000}
                    value={form.introduction}
                    onChange={(e) =>
                      setField(
                        "introduction",
                        e.target.value
                      )
                    }
                    placeholder="Chia sẻ về chuyên môn, kinh nghiệm và định hướng giảng dạy..."
                  />
                </label>

                {/* XÁC NHẬN */}
                <label className="ins-checkbox">
                  <input
                    type="checkbox"
                    required
                    checked={form.accepted}
                    onChange={(e) =>
                      setField(
                        "accepted",
                        e.target.checked
                      )
                    }
                  />

                  <span>
                    Tôi xác nhận các thông tin đăng ký
                    là chính xác và đồng ý tạo tài khoản
                    giảng viên trên CGNdemy.
                  </span>
                </label>

                {/* THÔNG BÁO LỖI */}
                {registerError && (
                  <p
                    role="alert"
                    style={{
                      margin: "4px 0",
                      padding: "12px 14px",
                      border: "1px solid #f1c6c6",
                      borderRadius: 9,
                      background: "#fff2f2",
                      color: "#a53131",
                      fontSize: 13,
                      lineHeight: 1.7,
                    }}
                  >
                    {registerError}
                  </p>
                )}

                <Turnstile
                  key={captchaKey}
                  onToken={setCaptchaToken}
                />

                {/* NÚT ĐĂNG KÝ */}
                <button
                  className="ins-btn ins-btn-neon ins-submit"
                  type="submit"
                  disabled={submitting || Boolean(user)}
                  style={{
                    opacity:
                      submitting || user ? 0.65 : 1,
                    cursor:
                      submitting || user
                        ? "not-allowed"
                        : "pointer",
                  }}
                >
                  {submitting
                    ? "Đang tạo tài khoản..."
                    : "Đăng ký giảng viên"}

                  {!submitting && (
                    <ArrowRight size={19} />
                  )}
                </button>

                {user ? (
                  <p className="ins-form-notice">
                    Bạn đang đăng nhập tài khoản
                    <strong> {user.email}</strong>.
                    Vui lòng đăng xuất trước khi tạo
                    tài khoản giảng viên mới.
                  </p>
                ) : (
                  <p className="ins-form-notice">
                    Đã có tài khoản?{" "}
                    <Link
                      to="/login"
                      style={{
                        color: "#099666",
                        fontWeight: 800,
                      }}
                    >
                      Đăng nhập
                    </Link>
                  </p>
                )}
              </form>
            </div>
          </div>
        </section>

        {/* ================= FAQ ================= */}
        <section
          className="ins-faq-section"
          id="instructor-faq"
        >
          <div className="ins-heading ins-heading-center">
            <span className="ins-eyebrow">
              CÂU HỎI THƯỜNG GẶP
            </span>

            <h2>
              Giải đáp dành cho{" "}
              <em>giảng viên tương lai</em>
            </h2>

            <p>
              Những thông tin bạn có thể cần biết
              trước khi bắt đầu xây dựng khóa học.
            </p>
          </div>

          <div className="ins-faq-list">
            {faqs.map((item, index) => (
              <div
                className={`ins-faq-item ${
                  activeFaq === index ? "open" : ""
                }`}
                key={item.question}
              >
                <button
                  type="button"
                  aria-expanded={activeFaq === index}
                  onClick={() =>
                    setActiveFaq(
                      activeFaq === index ? -1 : index
                    )
                  }
                >
                  <span>{item.question}</span>
                  <ChevronDown size={21} />
                </button>

                {activeFaq === index && (
                  <p>{item.answer}</p>
                )}
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* ================= FOOTER ================= */}
      <footer className="ins-footer">
        <div className="ins-footer-inner">
          <div className="ins-footer-grid">
            <div className="ins-footer-brand">
              <Link to="/" className="ins-logo">
                <span className="ins-logo-icon">
                  <GraduationCap size={23} />
                </span>

                <span>
                  CGN<span>demy</span>
                </span>
              </Link>

              <p>
                Nền tảng học tập trực tuyến giúp
                kết nối kiến thức và phát triển
                những kỹ năng có giá trị.
              </p>

              <div className="ins-social">
                <a
                  href="https://facebook.com"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Facebook"
                >
                  <Facebook size={18} />
                </a>

                <a
                  href="https://youtube.com"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="YouTube"
                >
                  <Youtube size={18} />
                </a>
              </div>
            </div>

            <div className="ins-footer-links">
              <h3>Khám phá</h3>
              <Link to="/">Trang chủ</Link>
              <Link to="/courses">Khóa học</Link>
              <a href="#instructor-benefits">
                Quyền lợi
              </a>
            </div>

            <div className="ins-footer-links">
              <h3>Dành cho giảng viên</h3>
              <a href="#instructor-process">
                Quy trình tham gia
              </a>
              <a href="#instructor-income">
                Cơ hội thu nhập
              </a>
              <a href="#instructor-application">
                Đăng ký giảng viên
              </a>
            </div>

            <div className="ins-footer-links">
              <h3>Hỗ trợ</h3>
              <a href="#instructor-faq">
                Câu hỏi thường gặp
              </a>
              <Link to="/login">
                Đăng nhập
              </Link>
              <Link to="/register">
                Đăng ký học viên
              </Link>
            </div>
          </div>

          <div className="ins-footer-bottom">
            <span>
              © {new Date().getFullYear()} CGNdemy.
            </span>
            <span>
              Học hôm nay, dẫn đầu ngày mai.
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
