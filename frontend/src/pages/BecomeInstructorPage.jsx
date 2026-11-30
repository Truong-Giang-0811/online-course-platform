
import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Clock3,
  DollarSign,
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
    title: "Giới thiệu bản thân",
    description:
      "Chuẩn bị thông tin cá nhân, lĩnh vực chuyên môn và ý tưởng khóa học.",
  },
  {
    number: "02",
    title: "Trao đổi hợp tác",
    description:
      "Thống nhất mục tiêu, nội dung dự kiến và điều kiện hợp tác với nền tảng.",
  },
  {
    number: "03",
    title: "Xây dựng khóa học",
    description:
      "Chuẩn bị chương trình, bài giảng, video và tài liệu học tập.",
  },
  {
    number: "04",
    title: "Xuất bản khóa học",
    description:
      "Sau khi được xét duyệt, khóa học có thể được công bố cho học viên.",
  },
];

const faqs = [
  {
    question: "Tôi có cần kinh nghiệm giảng dạy trước đây không?",
    answer:
      "Kinh nghiệm giảng dạy là một lợi thế. Tuy nhiên, chuyên môn thực tế, khả năng truyền đạt và ý tưởng khóa học cũng là những yếu tố quan trọng.",
  },
  {
    question: "Tôi có thể tự lựa chọn chủ đề khóa học không?",
    answer:
      "Bạn có thể đề xuất chủ đề phù hợp với chuyên môn. Nội dung sẽ được xem xét trước khi xuất bản.",
  },
  {
    question: "Tôi có thể tạo nhiều khóa học không?",
    answer:
      "Mục tiêu của hệ thống là cho phép giảng viên quản lý và phát triển nhiều khóa học theo chuyên môn, tùy theo quyền tài khoản và quy trình phê duyệt.",
  },
  {
    question: "Thu nhập của giảng viên được tính như thế nào?",
    answer:
      "Doanh thu và tỷ lệ chia sẻ sẽ được xác định theo chính sách hợp tác chính thức. Hiện chưa có mức thu nhập được cam kết.",
  },
  {
    question: "Sau khi điền biểu mẫu, hồ sơ đã được gửi chưa?",
    answer:
      "Chưa. Phiên bản frontend hiện tại chỉ cho phép nhập và xem trước hồ sơ. Chức năng gửi và lưu dữ liệu sẽ được tích hợp sau.",
  },
];

const emptyForm = {
  fullName: "",
  email: "",
  phone: "",
  specialty: "",
  experience: "",
  courseTitle: "",
  introduction: "",
  accepted: false,
};

export default function BecomeInstructorPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeFaq, setActiveFaq] = useState(0);
  const [form, setForm] = useState(emptyForm);
  const [preview, setPreview] = useState(false);

  const setField = (field, value) => {
    setForm((old) => ({ ...old, [field]: value }));
    setPreview(false);
  };

  const goToForm = () => {
    document
      .getElementById("instructor-application")
      ?.scrollIntoView({ behavior: "smooth" });
    setMenuOpen(false);
  };

  const submitForm = (event) => {
    event.preventDefault();
    setPreview(true);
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
            <a href="#instructor-benefits" onClick={() => setMenuOpen(false)}>
              Quyền lợi
            </a>
            <a href="#instructor-income" onClick={() => setMenuOpen(false)}>
              Cơ hội thu nhập
            </a>
            <a href="#instructor-process" onClick={() => setMenuOpen(false)}>
              Quy trình
            </a>
            <a href="#instructor-faq" onClick={() => setMenuOpen(false)}>
              Giải đáp
            </a>
          </nav>

          <div className="ins-header-actions">
            <Link to="/" className="ins-home-link">
              Trang chủ
            </Link>
            <button className="ins-btn ins-btn-dark" onClick={goToForm}>
              Đăng ký giảng viên <ArrowUpRight size={17} />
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
                <Sparkles size={16} /> TRỞ THÀNH GIẢNG VIÊN CGNDEMY
              </span>

              <h1>
                Chia sẻ kiến thức.
                <br />
                <em>Lan tỏa cảm hứng.</em>
              </h1>

              <p>
                Bạn có chuyên môn và đam mê giảng dạy? Hãy biến
                kinh nghiệm thành những khóa học chất lượng, mở
                rộng cơ hội và cùng CGNdemy truyền cảm hứng
                học tập đến nhiều người hơn.
              </p>

              <div className="ins-hero-actions">
                <button
                  className="ins-btn ins-btn-neon"
                  onClick={goToForm}
                >
                  Bắt đầu giảng dạy <ArrowRight size={19} />
                </button>

                <a href="#instructor-benefits" className="ins-btn ins-btn-outline">
                  Khám phá quyền lợi <ArrowUpRight size={18} />
                </a>
              </div>

              <div className="ins-hero-checks">
                <span><CheckCircle2 size={17} /> Chủ động nội dung</span>
                <span><CheckCircle2 size={17} /> Phát triển chuyên môn</span>
                <span><CheckCircle2 size={17} /> Hợp tác linh hoạt</span>
              </div>
            </div>

            <div className="ins-hero-photo">
              <img
                src={photo("photo-1524178232363-1fb2b075b655", 1400)}
                alt="Giảng viên chia sẻ kiến thức trong lớp học"
              />

              <div className="ins-hero-float">
                <span><PlayCircle size={25} /></span>
                <div>
                  <strong>Kiến thức của bạn có giá trị</strong>
                  <small>Hãy tạo nên khóa học của riêng mình</small>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ================= TRUST STRIP ================= */}
        <section className="ins-trust">
          <div><ShieldCheck size={21} /> Nền tảng học tập trực tuyến</div>
          <div><BookOpen size={21} /> Quản lý bài học có cấu trúc</div>
          <div><HeartHandshake size={21} /> Cùng phát triển tri thức</div>
        </section>

        {/* ================= BENEFITS ================= */}
        <section className="ins-section" id="instructor-benefits">
          <div className="ins-heading ins-heading-center">
            <span className="ins-eyebrow">QUYỀN LỢI GIẢNG VIÊN</span>
            <h2>
              Khám phá cơ hội khi đồng hành
              <em> cùng CGNdemy.</em>
            </h2>
            <p>
              Không chỉ chia sẻ kiến thức, bạn còn có thể
              xây dựng những sản phẩm giáo dục mang dấu ấn riêng.
            </p>
          </div>

          <div className="ins-benefit-grid">
            {benefits.map((benefit, index) => {
              const Icon = benefit.icon;
              return (
                <article className="ins-benefit-card" key={benefit.title}>
                  <span className={`ins-benefit-icon ins-color-${index}`}>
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
                src={photo("photo-1434030216411-0b793f4b4173", 1100)}
                alt="Chuẩn bị nội dung và tài liệu khóa học"
                loading="lazy"
              />
              <div className="ins-image-note">
                <Video size={23} />
                <div>
                  <strong>Biến ý tưởng thành bài học</strong>
                  <small>Xây dựng khóa học theo chuyên môn</small>
                </div>
              </div>
            </div>

            <div className="ins-create-text">
              <span className="ins-eyebrow">TẠO KHÓA HỌC CỦA BẠN</span>
              <h2>
                Tập trung vào chuyên môn.
                <em> Xây dựng bài giảng theo cách của bạn.</em>
              </h2>
              <p>
                Từ một ý tưởng ban đầu, hãy phát triển nội dung
                thành khóa học có mục tiêu, chương trình và bài
                giảng rõ ràng.
              </p>

              <div className="ins-create-list">
                <div>
                  <span><Lightbulb size={21} /></span>
                  <div>
                    <strong>Lựa chọn chủ đề</strong>
                    <p>Giảng dạy những điều bạn hiểu rõ nhất.</p>
                  </div>
                </div>
                <div>
                  <span><BookOpen size={21} /></span>
                  <div>
                    <strong>Xây dựng chương trình</strong>
                    <p>Chia nội dung thành chương và bài học.</p>
                  </div>
                </div>
                <div>
                  <span><Laptop size={21} /></span>
                  <div>
                    <strong>Chuẩn bị nội dung</strong>
                    <p>Kết hợp video, tài liệu và ví dụ thực hành.</p>
                  </div>
                </div>
              </div>

              <button className="ins-btn ins-btn-dark" onClick={goToForm}>
                Đăng ký tham gia <ArrowRight size={18} />
              </button>
            </div>
          </div>
        </section>

        {/* ================= INCOME ================= */}
        <section className="ins-section" id="instructor-income">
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
                Khóa học trực tuyến là một cách để bạn
                chia sẻ kiến thức và phát triển nguồn thu
                từ nội dung giáo dục.
              </p>

              <div className="ins-income-checks">
                <span><CheckCircle2 size={17} /> Đề xuất khóa học trả phí</span>
                <span><CheckCircle2 size={17} /> Phát triển thương hiệu cá nhân</span>
                <span><CheckCircle2 size={17} /> Mở rộng cơ hội hợp tác</span>
              </div>

              <small>
                Cơ chế chia sẻ doanh thu và điều kiện thanh toán
                sẽ được xác định trong chính sách hợp tác chính thức.
              </small>
            </div>

            <div className="ins-income-visual">
              <div className="ins-income-circle">
                <DollarSign size={66} />
              </div>
              <div className="ins-income-card">
                <TrendingUp size={24} />
                <strong>Giá trị từ tri thức</strong>
                <span>Khám phá cơ hội cùng CGNdemy</span>
              </div>
            </div>
          </div>
        </section>

        {/* ================= PROCESS ================= */}
        <section className="ins-section" id="instructor-process">
          <div className="ins-heading ins-heading-center">
            <span className="ins-eyebrow">HÀNH TRÌNH GIẢNG DẠY</span>
            <h2>
              Bắt đầu chỉ với <em>4 bước</em>
            </h2>
            <p>
              Quy trình dự kiến từ ý tưởng ban đầu
              đến khi khóa học có thể được xuất bản.
            </p>
          </div>

          <div className="ins-process-grid">
            {process.map((step) => (
              <article className="ins-process-card" key={step.number}>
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
                Giới thiệu về bản thân và ý tưởng khóa học
                mà bạn mong muốn phát triển.
              </p>
            </div>
            <button className="ins-btn ins-btn-neon" onClick={goToForm}>
              Tìm hiểu đăng ký giảng viên
              <ArrowRight size={18} />
            </button>
          </div>
        </section>

        {/* ================= APPLICATION ================= */}
        <section className="ins-section ins-application" id="instructor-application">
          <div className="ins-application-layout">
            <div className="ins-application-intro">
              <span className="ins-eyebrow">HỒ SƠ GIẢNG VIÊN</span>
              <h2>
                Bắt đầu hành trình
                <em> cùng CGNdemy.</em>
              </h2>
              <p>
                Hãy chia sẻ chuyên môn, kinh nghiệm và
                ý tưởng khóa học mà bạn muốn xây dựng.
              </p>

              <img
                src={photo("photo-1556761175-b413da4baf72", 900)}
                alt="Nhóm chuyên gia trao đổi công việc"
                loading="lazy"
              />

              <div className="ins-application-note">
                <Mail size={23} />
                <div>
                  <strong>Thông tin đăng ký</strong>
                  <span>
                    Biểu mẫu hiện tại chỉ dùng để nhập
                    và xem trước hồ sơ, chưa kết nối server.
                  </span>
                </div>
              </div>
            </div>

            <div className="ins-form-card">
              <div className="ins-form-title">
                <span><GraduationCap size={25} /></span>
                <div>
                  <h3>Đăng ký trở thành giảng viên</h3>
                  <p>Điền thông tin để xem trước hồ sơ của bạn.</p>
                </div>
              </div>

              <form onSubmit={submitForm}>
                <div className="ins-form-row">
                  <label>
                    Họ và tên *
                    <input
                      required
                      value={form.fullName}
                      onChange={(e) => setField("fullName", e.target.value)}
                      placeholder="Nhập họ và tên"
                    />
                  </label>

                  <label>
                    Số điện thoại *
                    <input
                      type="tel"
                      required
                      value={form.phone}
                      onChange={(e) => setField("phone", e.target.value)}
                      placeholder="Nhập số điện thoại"
                    />
                  </label>
                </div>

                <label>
                  Email *
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setField("email", e.target.value)}
                    placeholder="example@email.com"
                  />
                </label>

                <div className="ins-form-row">
                  <label>
                    Lĩnh vực chuyên môn *
                    <select
                      required
                      value={form.specialty}
                      onChange={(e) => setField("specialty", e.target.value)}
                    >
                      <option value="">Chọn lĩnh vực</option>
                      <option value="Lập trình">Lập trình</option>
                      <option value="AI / Dữ liệu">AI / Dữ liệu</option>
                      <option value="Thiết kế">Thiết kế</option>
                      <option value="Marketing">Marketing</option>
                      <option value="Kinh doanh">Kinh doanh</option>
                      <option value="Ngoại ngữ">Ngoại ngữ</option>
                      <option value="Kỹ năng mềm">Kỹ năng mềm</option>
                      <option value="Khác">Khác</option>
                    </select>
                  </label>

                  <label>
                    Kinh nghiệm *
                    <select
                      required
                      value={form.experience}
                      onChange={(e) => setField("experience", e.target.value)}
                    >
                      <option value="">Chọn kinh nghiệm</option>
                      <option>Dưới 1 năm</option>
                      <option>1 - 3 năm</option>
                      <option>3 - 5 năm</option>
                      <option>Trên 5 năm</option>
                    </select>
                  </label>
                </div>

                <label>
                  Tên khóa học dự kiến *
                  <input
                    required
                    value={form.courseTitle}
                    onChange={(e) => setField("courseTitle", e.target.value)}
                    placeholder="Ví dụ: Lập trình ReactJS từ cơ bản"
                  />
                </label>

                <label>
                  Giới thiệu về bản thân
                  <textarea
                    rows={5}
                    value={form.introduction}
                    onChange={(e) => setField("introduction", e.target.value)}
                    placeholder="Chia sẻ về chuyên môn, kinh nghiệm và định hướng giảng dạy..."
                  />
                </label>

                <label className="ins-checkbox">
                  <input
                    type="checkbox"
                    required
                    checked={form.accepted}
                    onChange={(e) => setField("accepted", e.target.checked)}
                  />
                  <span>
                    Tôi xác nhận thông tin là chính xác và hiểu
                    rằng biểu mẫu này chỉ dùng để xem trước hồ sơ.
                  </span>
                </label>

                <button className="ins-btn ins-btn-neon ins-submit" type="submit">
                  Xem trước hồ sơ <ArrowRight size={19} />
                </button>

                <p className="ins-form-notice">
                  Chưa gửi hoặc lưu thông tin lên hệ thống.
                  Chức năng này sẽ được tích hợp sau.
                </p>
              </form>

              {preview && (
                <div className="ins-form-preview" role="status">
                  <h4><CheckCircle2 size={21} /> Hồ sơ xem trước</h4>
                  <p><b>Họ tên:</b> {form.fullName}</p>
                  <p><b>Email:</b> {form.email}</p>
                  <p><b>Điện thoại:</b> {form.phone}</p>
                  <p><b>Chuyên môn:</b> {form.specialty}</p>
                  <p><b>Kinh nghiệm:</b> {form.experience}</p>
                  <p><b>Khóa học đề xuất:</b> {form.courseTitle}</p>
                  <p><b>Giới thiệu:</b> {form.introduction || "Chưa nhập"}</p>
                  <small>Đây là bản xem trước. Hồ sơ chưa được gửi.</small>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* ================= FAQ ================= */}
        <section className="ins-faq-section" id="instructor-faq">
          <div className="ins-heading ins-heading-center">
            <span className="ins-eyebrow">CÂU HỎI THƯỜNG GẶP</span>
            <h2>
              Giải đáp dành cho <em>giảng viên tương lai</em>
            </h2>
            <p>
              Những thông tin bạn có thể cần biết trước
              khi bắt đầu xây dựng khóa học.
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
                    setActiveFaq(activeFaq === index ? -1 : index)
                  }
                >
                  <span>{item.question}</span>
                  <ChevronDown size={21} />
                </button>
                {activeFaq === index && <p>{item.answer}</p>}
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
                <span>CGN<span>demy</span></span>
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
              <a href="#instructor-benefits">Quyền lợi</a>
            </div>

            <div className="ins-footer-links">
              <h3>Dành cho giảng viên</h3>
              <a href="#instructor-process">Quy trình tham gia</a>
              <a href="#instructor-income">Cơ hội thu nhập</a>
              <a href="#instructor-application">Hồ sơ giảng viên</a>
            </div>

            <div className="ins-footer-links">
              <h3>Hỗ trợ</h3>
              <a href="#instructor-faq">Câu hỏi thường gặp</a>
              <Link to="/login">Đăng nhập</Link>
              <Link to="/register">Đăng ký tài khoản</Link>
            </div>
          </div>

          <div className="ins-footer-bottom">
            <span>© {new Date().getFullYear()} CGNdemy.</span>
            <span>Học hôm nay, dẫn đầu ngày mai.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
