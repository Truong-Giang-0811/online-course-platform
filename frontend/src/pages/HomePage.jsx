
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/auth-context";
import { discoveryApi } from "../api/services";
import CourseCard from "../components/marketplace/CourseCard";

import {
  ArrowRight,
  ArrowUpRight,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Code2,
  Facebook,
  GraduationCap,
  HeartHandshake,
  Laptop,
  Lightbulb,
  Mail,
  Menu,
  Search,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  TrendingUp,
  Users,
  WandSparkles,
  X,
  Youtube,
} from "lucide-react";

import "./HomePage.css";

const photo = (id, width = 1200) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=85`;

// ===========================
// BANNER TRANG CHỦ
// ===========================

const slides = [
  {
    label: "CHÀO MỪNG ĐẾN VỚI CGNDEMY",
    title: "Học hôm nay.",
    highlight: "Dẫn đầu ngày mai.",
    description:
      "Đầu tư vào tri thức là đầu tư cho tương lai. Khám phá những kỹ năng từ công nghệ, thiết kế đến kinh doanh và phát triển theo cách của riêng bạn.",
    image: photo("photo-1516321318423-f06f85e504b3", 1920),
  },
  {
    label: "KHÁM PHÁ THẾ GIỚI CÔNG NGHỆ",
    title: "Làm chủ kỹ năng.",
    highlight: "Mở rộng cơ hội.",
    description:
      "Bắt đầu với lập trình, trí tuệ nhân tạo và những công cụ kỹ thuật số. Từng bước chinh phục kiến thức mới cùng CGNdemy.",
    image: photo("photo-1498050108023-c5249f4df085", 1920),
  },
  {
    label: "HỌC TẬP VÀ PHÁT TRIỂN",
    title: "Không ngừng học hỏi.",
    highlight: "Không ngừng phát triển.",
    description:
      "Học tập chủ động, khám phá lĩnh vực yêu thích và tích lũy những kỹ năng hữu ích để sẵn sàng cho tương lai.",
    image: photo("photo-1523240795612-9a054b0db644", 1920),
  },
];

// ===========================
// DANH MỤC CÓ HÌNH ẢNH
// ===========================

const topics = [
  {
    name: "AI & ChatGPT",
    description: "Công nghệ trí tuệ nhân tạo",
    keyword: "AI",
    image: photo("photo-1677442136019-21780ecad995", 900),
    color: "#149ed9",
    icon: WandSparkles,
  },
  {
    name: "Lập trình Web",
    description: "Website và ứng dụng",
    keyword: "lập trình",
    image: photo("photo-1498050108023-c5249f4df085", 900),
    color: "#20a58b",
    icon: Code2,
  },
  {
    name: "Microsoft Excel",
    description: "Phân tích và xử lý dữ liệu",
    keyword: "Excel",
    image: photo("photo-1460925895917-afdab827c52f", 900),
    color: "#ef9c82",
    icon: Laptop,
  },
  {
    name: "Thiết kế UI/UX",
    description: "Sáng tạo trải nghiệm số",
    keyword: "thiết kế",
    image: photo("photo-1561070791-2526d30994b5", 900),
    color: "#9174d0",
    icon: Lightbulb,
  },
  {
    name: "Digital Marketing",
    description: "Marketing và truyền thông",
    keyword: "marketing",
    image: photo("photo-1552664730-d307ca884978", 900),
    color: "#edb45b",
    icon: TrendingUp,
  },
  {
    name: "Kỹ năng mềm",
    description: "Giao tiếp và phát triển",
    keyword: "kỹ năng",
    image: photo("photo-1521737711867-e3b97375f902", 900),
    color: "#5fa9c1",
    icon: HeartHandshake,
  },
];

// Dữ liệu dự phòng cho giao diện
const sampleCourses = [
  {
    id: "sample-ai",
    title: "Làm chủ AI và ứng dụng trong công việc",
    category: "Trí tuệ nhân tạo",
    instructor: "CGNdemy",
    image: photo("photo-1677442136019-21780ecad995", 700),
    price: 499000,
  },
  {
    id: "sample-web",
    title: "Lập trình Web Fullstack từ cơ bản đến nâng cao",
    category: "Lập trình",
    instructor: "CGNdemy",
    image: photo("photo-1498050108023-c5249f4df085", 700),
    price: 799000,
  },
  {
    id: "sample-design",
    title: "Thiết kế UI/UX chuyên nghiệp với Figma",
    category: "Thiết kế",
    instructor: "CGNdemy",
    image: photo("photo-1561070791-2526d30994b5", 700),
    price: 399000,
  },
  {
    id: "sample-marketing",
    title: "Digital Marketing từ cơ bản đến thực hành",
    category: "Kinh doanh",
    instructor: "CGNdemy",
    image: photo("photo-1460925895917-afdab827c52f", 700),
    price: 459000,
  },
];

const benefits = [
  {
    icon: Clock3,
    title: "Học mọi lúc, mọi nơi",
    text: "Chủ động thời gian và tốc độ học tập phù hợp với bản thân.",
  },
  {
    icon: BookOpen,
    title: "Nhiều lĩnh vực đa dạng",
    text: "Khám phá công nghệ, kinh doanh, thiết kế và nhiều kỹ năng.",
  },
  {
    icon: Award,
    title: "Lộ trình rõ ràng",
    text: "Nội dung được chia thành từng chương và bài học.",
  },
  {
    icon: Users,
    title: "Phát triển bản thân",
    text: "Tích lũy kiến thức và mở rộng cơ hội trong tương lai.",
  },
];

const faqs = [
  {
    question: "Làm thế nào để đăng ký tài khoản CGNdemy?",
    answer:
      "Nhấn Đăng ký miễn phí trên thanh điều hướng, điền thông tin cần thiết và hoàn tất quá trình tạo tài khoản.",
  },
  {
    question: "Tôi có thể đăng ký khóa học như thế nào?",
    answer:
      "Chọn khóa học bạn quan tâm, xem chi tiết rồi thực hiện đăng ký. Với khóa học trả phí, bạn cần hoàn tất thanh toán.",
  },
  {
    question: "CGNdemy có khóa học miễn phí không?",
    answer:
      "CGNdemy hỗ trợ cả khóa học miễn phí và trả phí. Bạn có thể khám phá các khóa học phù hợp với nhu cầu.",
  },
  {
    question: "Tôi có thể học trên điện thoại không?",
    answer:
      "Bạn có thể truy cập CGNdemy bằng trình duyệt trên điện thoại, máy tính bảng hoặc máy tính.",
  },
  {
    question: "Tôi có thể xem lại bài học không?",
    answer:
      "Bạn có thể truy cập lại những bài học thuộc các khóa học mà tài khoản vẫn còn quyền truy cập.",
  },
  {
    question: "Làm thế nào để trở thành giảng viên?",
    answer:
      "Truy cập trang Trở thành giảng viên để tìm hiểu cơ hội hợp tác. Chức năng gửi hồ sơ trực tuyến sẽ được tích hợp sau.",
  },
];

const formatPrice = (value) =>
  Number(value) === 0
    ? "Miễn phí"
    : `${Number(value || 0).toLocaleString("vi-VN")}₫`;

// ===========================
// COMPONENT TRANG CHỦ
// ===========================

export default function HomePage() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [activeSlide, setActiveSlide] = useState(0);
  const [pauseSlider, setPauseSlider] = useState(false);
  const [categoryIndex, setCategoryIndex] = useState(0);
  const [openFaq, setOpenFaq] = useState(0);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [keyword, setKeyword] = useState("");

  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);

  // Banner tự chuyển sau 3 giây
  useEffect(() => {
    if (pauseSlider) return undefined;

    const timer = window.setInterval(() => {
      setActiveSlide(
        (current) => (current + 1) % slides.length
      );
    }, 3000);

    return () => window.clearInterval(timer);
  }, [pauseSlider]);

  // Lấy dữ liệu khóa học từ backend hiện tại
  useEffect(() => {
    let mounted = true;

    discoveryApi
      .list({
        page: 1,
        limit: 8,
        sortBy: "newest",
      })
      .then((response) => {
        if (!mounted) return;

        const data = response?.data;

        const list = Array.isArray(data)
          ? data
          : Array.isArray(data?.courses)
            ? data.courses
            : Array.isArray(data?.items)
              ? data.items
              : [];

        setCourses(list);
      })
      .catch((error) => {
        console.error("Không tải được khóa học:", error);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const nextSlide = () => {
    setActiveSlide(
      (current) => (current + 1) % slides.length
    );
  };

  const previousSlide = () => {
    setActiveSlide(
      (current) =>
        (current - 1 + slides.length) % slides.length
    );
  };

  const moveCategory = (direction) => {
    setCategoryIndex(
      (current) =>
        (current + direction + topics.length) % topics.length
    );
  };

  const visibleTopics = Array.from(
    { length: 3 },
    (_, index) => topics[(categoryIndex + index) % topics.length]
  );

  const handleSearch = (event) => {
    event.preventDefault();

    const query = keyword.trim();

    navigate(
      query
        ? `/courses?keyword=${encodeURIComponent(query)}`
        : "/courses"
    );

    setMobileMenu(false);
  };

  const goToTopic = (topic) => {
    navigate(
      `/courses?keyword=${encodeURIComponent(topic.keyword)}`
    );
  };

  const displayCourses = courses.length > 0 ? courses : sampleCourses;
  const hasRealCourses = courses.length > 0;

  return (
    <div className="marketplace-page cgn-home">

      {/* ==========================
          HEADER
      ========================== */}

      <header className="cgn-header">
        <div className="cgn-header-main">
          <Link to="/" className="cgn-logo">
            <span className="cgn-logo-icon">
              <GraduationCap size={25} />
            </span>

            <span>
              CGN<span>demy</span>
            </span>
          </Link>

          <nav
            className={`cgn-nav ${
              mobileMenu ? "cgn-nav-open" : ""
            }`}
          >
            <Link
              to="/courses"
              onClick={() => setMobileMenu(false)}
            >
              Khóa học
            </Link>

            <a
              href="#danh-muc"
              onClick={() => setMobileMenu(false)}
            >
              Danh mục
            </a>

            <a
              href="#lo-trinh"
              onClick={() => setMobileMenu(false)}
            >
              Lộ trình học
            </a>

            <Link
              to="/become-instructor"
              onClick={() => setMobileMenu(false)}
            >
              Trở thành giảng viên
            </Link>
          </nav>

          <form className="cgn-search" onSubmit={handleSearch}>
            <Search size={18} />

            <input
              type="search"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="Tìm khóa học bạn yêu thích..."
              aria-label="Tìm kiếm khóa học"
            />

            <button
              type="submit"
              aria-label="Tìm kiếm"
            >
              <Search size={18} />
            </button>
          </form>

          <div className="cgn-header-actions">
            {user?.role === "student" && (
              <Link
                to="/cart"
                className="cgn-cart"
                aria-label="Giỏ hàng"
              >
                <ShoppingCart size={21} />
              </Link>
            )}

            {user ? (
              <Link
                to="/dashboard"
                className="cgn-register-btn"
              >
                Tài khoản của tôi
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="cgn-login-btn"
                >
                  Đăng nhập
                </Link>

                <Link
                  to="/register"
                  className="cgn-register-btn"
                >
                  Đăng ký miễn phí
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            className="cgn-menu-toggle"
            aria-label="Mở menu"
            aria-expanded={mobileMenu}
            onClick={() => setMobileMenu(!mobileMenu)}
          >
            {mobileMenu ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </header>

      <main>

        {/* ==========================
            HERO SLIDER
        ========================== */}

        <section
          className="cgn-hero"
          aria-label="Giới thiệu CGNdemy"
          onMouseEnter={() => setPauseSlider(true)}
          onMouseLeave={() => setPauseSlider(false)}
        >
          <div className="cgn-hero-backgrounds">
            {slides.map((item, index) => (
              <div
                key={item.label}
                className={`cgn-hero-slide ${
                  activeSlide === index ? "is-active" : ""
                }`}
                style={{
                  backgroundImage: `
                    linear-gradient(
                      90deg,
                      rgba(2,35,25,.97) 0%,
                      rgba(2,40,29,.91) 39%,
                      rgba(2,40,29,.42) 75%,
                      rgba(2,40,29,.24) 100%
                    ),
                    url("${item.image}")
                  `,
                }}
                aria-hidden={activeSlide !== index}
              />
            ))}
          </div>

          <div className="cgn-hero-inner">
            <div
              key={activeSlide}
              className="cgn-hero-content"
            >
              <div className="cgn-hero-tag">
                <Sparkles size={16} />
                {slides[activeSlide].label}
              </div>

              <h1>
                {slides[activeSlide].title}
                <span>
                  {slides[activeSlide].highlight}
                </span>
              </h1>

              <p>{slides[activeSlide].description}</p>

              <div className="cgn-hero-buttons">
                <Link
                  to="/courses"
                  className="cgn-btn cgn-btn-green"
                >
                  Khám phá khóa học
                  <ArrowRight size={18} />
                </Link>

                <Link
                  to="/become-instructor"
                  className="cgn-btn cgn-btn-outline"
                >
                  Dành cho giảng viên
                  <ArrowUpRight size={18} />
                </Link>
              </div>

              <div className="cgn-hero-features">
                <span>
                  <CheckCircle2 size={16} />
                  Học linh hoạt
                </span>

                <span>
                  <CheckCircle2 size={16} />
                  Nội dung đa dạng
                </span>

                <span>
                  <CheckCircle2 size={16} />
                  Phát triển kỹ năng
                </span>
              </div>
            </div>
          </div>

          <div className="cgn-slider-controls">
            <button
              type="button"
              onClick={previousSlide}
              aria-label="Slide trước"
            >
              <ChevronLeft size={21} />
            </button>

            <div className="cgn-slider-dots">
              {slides.map((item, index) => (
                <button
                  key={item.label}
                  type="button"
                  className={
                    activeSlide === index ? "active" : ""
                  }
                  onClick={() => setActiveSlide(index)}
                  aria-label={`Chuyển đến slide ${index + 1}`}
                  aria-current={
                    activeSlide === index ? "true" : undefined
                  }
                />
              ))}
            </div>

            <button
              type="button"
              onClick={nextSlide}
              aria-label="Slide tiếp theo"
            >
              <ChevronRight size={21} />
            </button>
          </div>
        </section>

        {/* ==========================
            THANH LỢI ÍCH
        ========================== */}

        <section className="cgn-benefit-strip">
          <div>
            <Clock3 size={19} />
            Học mọi lúc, mọi nơi
          </div>

          <div>
            <BookOpen size={19} />
            Chủ đề đa dạng
          </div>

          <div>
            <GraduationCap size={19} />
            Lộ trình rõ ràng
          </div>

          <div>
            <ShieldCheck size={19} />
            Học tập chủ động
          </div>
        </section>

        {/* ==========================
            DANH MỤC CÓ ẢNH
        ========================== */}

        <section
          className="cgn-topic-showcase"
          id="danh-muc"
        >
          <div className="cgn-topic-container">

            <div className="cgn-topic-intro">
              <span className="cgn-section-label">
                KHÁM PHÁ KỸ NĂNG
              </span>

              <h2>
                Học các kỹ năng
                <br />
                <em>thiết yếu</em> cho
                <br />
                sự nghiệp và
                <br />
                cuộc sống.
              </h2>

              <p>
                CGNdemy đồng hành cùng bạn khám phá
                những kỹ năng đang được quan tâm,
                từ công nghệ mới đến các công cụ
                hữu ích trong công việc.
              </p>

              <Link
                to="/courses"
                className="cgn-topic-discover"
              >
                Khám phá tất cả
                <ArrowUpRight size={18} />
              </Link>
            </div>

            <div className="cgn-topic-right">
              <div className="cgn-topic-cards">
                {visibleTopics.map((topic, index) => (
                  <button
                    key={`${topic.name}-${index}`}
                    className="cgn-topic-card"
                    type="button"
                    onClick={() => goToTopic(topic)}
                    style={{
                      "--topic-color": topic.color,
                    }}
                  >
                    <img
                      src={topic.image}
                      alt={topic.name}
                      loading="lazy"
                    />

                    <div className="cgn-topic-card-label">
                      <div>
                        <strong>{topic.name}</strong>
                        <span>{topic.description}</span>
                      </div>

                      <ArrowRight size={22} />
                    </div>
                  </button>
                ))}
              </div>

              <div className="cgn-topic-controls">
                <button
                  type="button"
                  onClick={() => moveCategory(-1)}
                  aria-label="Danh mục trước"
                >
                  <ChevronLeft size={20} />
                </button>

                <div className="cgn-topic-dots">
                  {topics.map((topic, index) => (
                    <button
                      key={topic.name}
                      type="button"
                      className={
                        categoryIndex === index ? "active" : ""
                      }
                      onClick={() => setCategoryIndex(index)}
                      aria-label={`Xem chủ đề ${topic.name}`}
                    />
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => moveCategory(1)}
                  aria-label="Danh mục tiếp theo"
                >
                  <ChevronRight size={20} />
                </button>
              </div>
            </div>

          </div>
        </section>

        {/* ==========================
            KHÓA HỌC NỔI BẬT
        ========================== */}

        <section
          className="cgn-section cgn-featured"
          id="khoa-hoc"
        >
          <div className="cgn-section-header">
            <div>
              <span className="cgn-section-label">
                KHÓA HỌC NỔI BẬT
              </span>

              <h2>
                Khám phá kiến thức.
                <em> Nâng tầm bản thân.</em>
              </h2>

              <p>
                Chọn chương trình phù hợp và
                phát triển những kỹ năng quan trọng.
              </p>
            </div>

            <Link
              to="/courses"
              className="cgn-text-link"
            >
              Xem tất cả
              <ArrowUpRight size={18} />
            </Link>
          </div>

          {loading ? (
            <div className="cgn-course-grid">
              {[1, 2, 3, 4].map((item) => (
                <div
                  key={item}
                  className="cgn-course-skeleton"
                />
              ))}
            </div>
          ) : (
            <div className="cgn-course-grid">
              {hasRealCourses
                ? displayCourses.slice(0, 8).map((course) => (
                    <CourseCard
                      key={course._id}
                      course={course}
                    />
                  ))
                : displayCourses.map((course) => (
                    <article
                      key={course.id}
                      className="cgn-course-card"
                    >
                      <div className="cgn-course-image">
                        <img
                          src={course.image}
                          alt={course.title}
                          loading="lazy"
                        />
                      </div>

                      <div className="cgn-course-info">
                        <span className="cgn-course-category">
                          {course.category}
                        </span>

                        <h3>{course.title}</h3>

                        <p>{course.instructor}</p>

                        <div className="cgn-course-bottom">
                          <strong>
                            {formatPrice(course.price)}
                          </strong>
                        </div>
                      </div>
                    </article>
                  ))}
            </div>
          )}
        </section>

        {/* ==========================
            LỘ TRÌNH HỌC TẬP
        ========================== */}

        <section
          className="cgn-learning-path"
          id="lo-trinh"
        >
          <div className="cgn-learning-inner">
            <div className="cgn-learning-image">
              <img
                src={photo(
                  "photo-1522202176988-66273c2fd55f",
                  1100
                )}
                alt="Nhóm học viên cùng học tập"
                loading="lazy"
              />

              <div className="cgn-image-badge">
                <GraduationCap size={25} />
                <div>
                  <strong>Học từng bước</strong>
                  <span>Từ kiến thức đến thực hành</span>
                </div>
              </div>
            </div>

            <div className="cgn-learning-content">
              <span className="cgn-section-label">
                HỌC THEO CÁCH CỦA BẠN
              </span>

              <h2>
                Con đường phát triển
                <em> bắt đầu từ đây.</em>
              </h2>

              <p>
                CGNdemy mang đến không gian học tập
                linh hoạt để bạn khám phá và theo đuổi
                những kỹ năng phù hợp với mục tiêu
                của riêng mình.
              </p>

              <ul>
                <li>
                  <CheckCircle2 size={20} />
                  Lựa chọn chủ đề phù hợp với sở thích
                </li>

                <li>
                  <CheckCircle2 size={20} />
                  Học theo từng chương và bài học
                </li>

                <li>
                  <CheckCircle2 size={20} />
                  Chủ động thời gian học tập
                </li>
              </ul>

              <Link
                to="/courses"
                className="cgn-btn cgn-btn-green"
              >
                Bắt đầu học ngay
                <ArrowRight size={18} />
              </Link>
            </div>
          </div>
        </section>

        {/* ==========================
            LỢI ÍCH HỌC TẬP
        ========================== */}

        <section className="cgn-section">
          <div className="cgn-section-header cgn-center-heading">
            <div>
              <span className="cgn-section-label">
                TRẢI NGHIỆM HỌC TẬP
              </span>

              <h2>
                Tại sao lựa chọn <em>CGNdemy?</em>
              </h2>

              <p>
                Kiến thức hữu ích và trải nghiệm
                học tập dễ tiếp cận dành cho mọi người.
              </p>
            </div>
          </div>

          <div className="cgn-advantages">
            {benefits.map((benefit) => {
              const Icon = benefit.icon;

              return (
                <article key={benefit.title}>
                  <span className="cgn-advantage-icon">
                    <Icon size={28} />
                  </span>

                  <h3>{benefit.title}</h3>

                  <p>{benefit.text}</p>
                </article>
              );
            })}
          </div>
        </section>

        {/* ==========================
            TRỞ THÀNH GIẢNG VIÊN
        ========================== */}

        <section
          className="cgn-teacher-section"
          id="giang-vien"
        >
          <div className="cgn-teacher-image">
            <img
              src={photo(
                "photo-1573496359142-b8d87734a5a2",
                1000
              )}
              alt="Giảng viên chia sẻ kiến thức"
              loading="lazy"
            />
          </div>

          <div className="cgn-teacher-content">
            <span className="cgn-section-label">
              DÀNH CHO NGƯỜI YÊU THÍCH GIẢNG DẠY
            </span>

            <h2>
              Chia sẻ kiến thức.
              <br />
              <em>Kiến tạo tương lai.</em>
            </h2>

            <p>
              Biến kinh nghiệm và chuyên môn thành
              những khóa học có giá trị. Cùng CGNdemy
              lan tỏa tri thức đến nhiều người hơn.
            </p>

            <div className="cgn-teacher-highlights">
              <span>
                <CheckCircle2 size={16} />
                Chủ động xây dựng khóa học
              </span>

              <span>
                <CheckCircle2 size={16} />
                Mở rộng cơ hội hợp tác
              </span>
            </div>

            <Link
              to="/become-instructor"
              className="cgn-btn cgn-btn-green"
            >
              Khám phá cơ hội giảng dạy
              <ArrowRight size={18} />
            </Link>
          </div>
        </section>

        {/* ==========================
            FAQ
        ========================== */}

        <section
          className="cgn-section cgn-faq"
          id="faq"
        >
          <div className="cgn-faq-layout">
            <div className="cgn-faq-intro">
              <span className="cgn-section-label">
                TRUNG TÂM HỖ TRỢ
              </span>

              <h2>
                Có thắc mắc?
                <br />
                <em>CGNdemy giải đáp!</em>
              </h2>

              <p>
                Tìm hiểu cách đăng ký tài khoản,
                tham gia khóa học và bắt đầu
                hành trình phát triển kỹ năng.
              </p>

              <div className="cgn-faq-support">
                <span className="cgn-faq-support-icon">
                  <Mail size={22} />
                </span>

                <div>
                  <strong>Thông tin hỗ trợ</strong>

                  <span>
                    Khám phá các câu hỏi phổ biến
                    và hướng dẫn sử dụng nền tảng.
                  </span>
                </div>
              </div>

              <img
                className="cgn-faq-image"
                src={photo(
                  "photo-1523240795612-9a054b0db644",
                  900
                )}
                alt="Học viên trao đổi trong lớp học"
                loading="lazy"
              />
            </div>

            <div className="cgn-faq-content">
              <span className="cgn-faq-heading">
                Câu hỏi phổ biến
              </span>

              {faqs.map((item, index) => (
                <div
                  key={item.question}
                  className={`cgn-faq-item ${
                    openFaq === index ? "is-open" : ""
                  }`}
                >
                  <button
                    type="button"
                    aria-expanded={openFaq === index}
                    onClick={() =>
                      setOpenFaq(
                        openFaq === index ? -1 : index
                      )
                    }
                  >
                    <span>{item.question}</span>

                    <span className="cgn-faq-toggle">
                      {openFaq === index ? "−" : "+"}
                    </span>
                  </button>

                  {openFaq === index && (
                    <p>{item.answer}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ==========================
            CTA CUỐI TRANG
        ========================== */}

        <section className="cgn-last-cta">
          <div>
            <span className="cgn-section-label">
              BẮT ĐẦU NGAY HÔM NAY
            </span>

            <h2>
              Tương lai bắt đầu từ những gì
              bạn học hôm nay.
            </h2>

            <p>
              Chọn lĩnh vực yêu thích và khám phá
              hành trình học tập cùng CGNdemy.
            </p>
          </div>

          <Link
            to="/courses"
            className="cgn-btn cgn-btn-green"
          >
            Khám phá khóa học
            <ArrowRight size={18} />
          </Link>
        </section>

      </main>

      {/* ==========================
          FOOTER
      ========================== */}

      <footer className="cgn-footer">
        <div className="cgn-footer-inner">

          <div className="cgn-footer-grid">

            <div className="cgn-footer-brand">
              <Link to="/" className="cgn-logo">
                <span className="cgn-logo-icon">
                  <GraduationCap size={24} />
                </span>

                <span>
                  CGN<span>demy</span>
                </span>
              </Link>

              <p>
                CGNdemy là nền tảng học tập trực tuyến,
                giúp bạn khám phá kiến thức, phát triển
                kỹ năng và theo đuổi mục tiêu của mình.
              </p>

              <div className="cgn-social">
                <a
                  href="https://facebook.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Facebook"
                >
                  <Facebook size={19} />
                </a>

                <a
                  href="https://youtube.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="YouTube"
                >
                  <Youtube size={19} />
                </a>
              </div>
            </div>

            <div>
              <h3>Khám phá</h3>
              <Link to="/courses">Tất cả khóa học</Link>
              <a href="/#danh-muc">Danh mục</a>
              <a href="/#khoa-hoc">Khóa học nổi bật</a>
              <a href="/#lo-trinh">Lộ trình học tập</a>
            </div>

            <div>
              <h3>CGNdemy</h3>
              <Link to="/">Trang chủ</Link>
              <Link to="/become-instructor">
                Trở thành giảng viên
              </Link>
              <a href="/#giang-vien">Dành cho giảng viên</a>
              <a href="/#faq">Câu hỏi thường gặp</a>
            </div>

            <div>
              <h3>Hỗ trợ</h3>
              <Link to="/login">Đăng nhập</Link>
              <Link to="/register">Đăng ký tài khoản</Link>
              <Link to="/courses">Tìm kiếm khóa học</Link>
              <a href="/#faq">Hướng dẫn sử dụng</a>
            </div>

            <div>
              <h3>Liên hệ</h3>

              <p>
                <Mail size={17} />
                Thông tin hỗ trợ đang cập nhật
              </p>

              <p>
                <BookOpen size={17} />
                Nền tảng giáo dục trực tuyến
              </p>

              <p>
                Việt Nam
              </p>
            </div>

          </div>

          <div className="cgn-footer-bottom">
            <span>
              © {new Date().getFullYear()} CGNdemy.
              All rights reserved.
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
