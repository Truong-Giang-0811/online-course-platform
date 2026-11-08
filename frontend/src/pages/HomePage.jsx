import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getErrorMessage } from "../api/client";
import { discoveryApi } from "../api/services";
import MarketplaceHeader from "../components/marketplace/MarketplaceHeader";
import CourseCard from "../components/marketplace/CourseCard";
import "./HomePage.css";

const pickRows = (response) => Array.isArray(response?.data) ? response.data : [];
const categoryIcon = ["✦", "⌘", "◈", "▤", "◎", "✧"];

export default function HomePage() {
  const [categories, setCategories] = useState([]);
  const [courses, setCourses] = useState([]);
  const [keyword, setKeyword] = useState("");
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      discoveryApi.filters(),
      discoveryApi.list({ page: 1, limit: 8, sortBy: "newest" }),
    ]).then(([filterResult, courseResult]) => {
      if (!active) return;
      if (filterResult.status === "fulfilled") setCategories(filterResult.value.data?.categories || []);
      if (courseResult.status === "fulfilled") setCourses(pickRows(courseResult.value));
      const rejected = [filterResult, courseResult].find((result) => result.status === "rejected");
      if (rejected) setError(getErrorMessage(rejected.reason, "Một phần dữ liệu marketplace chưa tải được."));
    }).finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);

  const visibleCourses = courses.filter((course) => {
    const text = `${course.title || ""} ${course.description || ""} ${course.instructor?.fullName || ""}`.toLowerCase();
    return text.includes(keyword.trim().toLowerCase());
  });

  return (
    <div className="marketplace-page">
      <MarketplaceHeader keyword={keyword} onKeywordChange={setKeyword} />
      <main>
        <section className="market-hero">
          <div className="market-hero-inner">
            <div className="market-hero-copy">
              <span className="market-eyebrow"><i /> NỀN TẢNG HỌC TẬP TRỰC TUYẾN</span>
              <h1>Mở rộng tri thức.<br /><em>Phát triển tương lai.</em></h1>
              <p>Khám phá các khóa học được xây dựng bởi giảng viên, học theo tốc độ của riêng bạn và đầu tư cho kỹ năng tiếp theo.</p>
              <div className="market-hero-actions">
                <a href="#khoa-hoc-noi-bat" className="market-button market-button-primary">Khám phá khóa học <span>→</span></a>
                <Link to="/register" className="market-button market-button-quiet">Tạo tài khoản miễn phí</Link>
              </div>
              <div className="market-proof"><div className="market-proof-avatars"><i>G</i><i>L</i><i>H</i></div><span><strong>Học tập chủ động</strong><small>Kiến thức cho hành trình dài hạn</small></span></div>
            </div>
            <div className="market-hero-art" aria-hidden="true">
              <div className="market-orbit orbit-a" /><div className="market-orbit orbit-b" />
              <div className="market-art-card card-main"><span className="art-card-label">LEARNING PATH</span><div className="art-book">✦</div><strong>Learn something<br />new every day.</strong><small>Kiến thức · Kỹ năng · Tương lai</small></div>
              <div className="market-art-card card-float"><span>✧</span><div><strong>Keep growing</strong><small>One lesson at a time</small></div></div>
              <div className="market-art-dot dot-one" /><div className="market-art-dot dot-two" />
            </div>
          </div>
          <div className="market-hero-bottom"><span>HỌC ĐIỀU BẠN QUAN TÂM</span><span>01 / DISCOVER YOUR POTENTIAL</span></div>
        </section>

        <section className="market-benefits">
          <article><span>◎</span><div><strong>Học tập linh hoạt</strong><small>Chủ động lựa chọn nội dung và thời gian học</small></div></article>
          <article><span>✦</span><div><strong>Nội dung có định hướng</strong><small>Khóa học được tổ chức theo từng chủ đề</small></div></article>
          <article><span>↗</span><div><strong>Phát triển kỹ năng</strong><small>Bắt đầu từ mục tiêu học tập của bạn</small></div></article>
        </section>

        <section className="market-section market-categories" id="danh-muc">
          <div className="market-section-heading"><div><span className="market-eyebrow">CHỌN LĨNH VỰC</span><h2>Khám phá theo danh mục</h2><p>Tìm chủ đề phù hợp với mục tiêu học tập của bạn.</p></div></div>
          {categories.length ? (
            <div className="market-category-grid">
              <button className="market-category" onClick={() => navigate("/courses")}><span>✧</span><strong>Tất cả</strong><small>Khám phá mọi chủ đề</small></button>
              {categories.slice(0, 7).map((category, index) => (
                <button key={category._id} className="market-category" onClick={() => navigate(`/courses?category=${category._id}`)}>
                  <span>{categoryIcon[index % categoryIcon.length]}</span><strong>{category.name}</strong><small>{category.description || "Khóa học theo chủ đề"}</small>
                </button>
              ))}
            </div>
          ) : <p className="market-muted">{loading ? "Đang tải danh mục..." : "Chưa có danh mục để hiển thị."}</p>}
        </section>

        <section className="market-section market-featured" id="khoa-hoc-noi-bat">
          <div className="market-section-heading market-course-heading">
            <div><span className="market-eyebrow">BẮT ĐẦU HÀNH TRÌNH</span><h2>Khóa học nổi bật</h2><p>Những nội dung đang được cung cấp trên OrbitLearn.</p></div>
            <Link to="/courses" className="market-text-link">Xem tất cả khóa học <span>→</span></Link>
          </div>
          {error && <div className="market-alert"><strong>Không tải được dữ liệu.</strong><span>{error}</span><small>Vui lòng thử tải lại trang sau ít phút.</small></div>}
          {loading ? <div className="market-course-grid">{Array.from({ length: 4 }).map((_, i) => <div className="market-skeleton" key={i}><i /><span /><span /><b /></div>)}</div>
            : visibleCourses.length ? <div className="market-course-grid">{visibleCourses.slice(0, 8).map((course) => <CourseCard key={course._id} course={course} />)}</div>
            : !error && <div className="market-empty"><span>✧</span><strong>Chưa có khóa học phù hợp</strong><p>Thử chọn danh mục khác hoặc quay lại sau.</p><button onClick={() => setKeyword("")}>Xóa tìm kiếm</button></div>}
        </section>

        <section className="market-cta" id="giang-vien">
          <div><span className="market-eyebrow">DÀNH CHO NGƯỜI CHIA SẺ KIẾN THỨC</span><h2>Biến chuyên môn thành<br /><em>giá trị học tập.</em></h2><p>Xây dựng khóa học và quản lý nội dung giảng dạy ngay trên OrbitLearn.</p></div>
          <Link to="/register" className="market-button market-button-light">Trở thành giảng viên <span>→</span></Link>
          <div className="market-cta-mark" aria-hidden="true">O</div>
        </section>
      </main>
      <footer className="market-footer"><Link to="/" className="market-logo"><i>O</i><span>Orbit<span>Learn</span></span></Link><p>Nền tảng học tập trực tuyến · Học tập suốt đời, phát triển không ngừng.</p><span>© {new Date().getFullYear()} OrbitLearn</span></footer>
    </div>
  );
}
