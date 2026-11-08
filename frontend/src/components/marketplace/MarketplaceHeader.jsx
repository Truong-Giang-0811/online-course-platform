import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/auth-context";

export default function MarketplaceHeader({ keyword, onKeywordChange }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  return (
    <header className="market-header">
      <div className="market-header-inner">
        <Link to="/" className="market-logo"><i>O</i><span>Orbit<span>Learn</span></span></Link>
        <nav className="market-nav"><a href="#danh-muc">Danh mục</a><a href="#khoa-hoc-noi-bat">Khóa học</a><a href="#giang-vien">Dành cho giảng viên</a></nav>
        <form className="market-search" onSubmit={(event) => { event.preventDefault(); navigate(`/courses?keyword=${encodeURIComponent(keyword.trim())}`); }}><span>⌕</span><input value={keyword} onChange={(event) => onKeywordChange(event.target.value)} placeholder="Tìm khóa học..." aria-label="Tìm khóa học" /></form>
        <div className="market-header-actions">
          {user?.role === "student" && <><Link to="/wishlist" className="market-login">Yêu thích</Link><Link to="/cart" className="market-login">Giỏ hàng</Link></>}
          {user ? <><Link to="/dashboard" className="market-login">Không gian làm việc</Link><button className="market-header-cta" onClick={() => navigate("/courses")}>Khóa học <span>→</span></button></>
            : <><Link to="/login" className="market-login">Đăng nhập</Link><Link to="/register" className="market-header-cta">Bắt đầu học <span>→</span></Link></>}
        </div>
      </div>
    </header>
  );
}
