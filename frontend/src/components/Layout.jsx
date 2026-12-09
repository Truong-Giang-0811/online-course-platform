
import { useState } from "react";
import {
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";

import { GraduationCap } from "lucide-react";

import { useAuth } from "../context/auth-context";
import { ROLE_LABELS } from "../utils/constants";

// ============================================================
// MENU THEO VAI TRÒ
// ============================================================

const menuByRole = {
  admin: [
    {
      to: "/dashboard",
      label: "Tổng quan",
      icon: "▦",
    },
    {
      to: "/manage-courses",
      label: "Quản lý khóa học",
      icon: "▤",
    },
    {
      to: "/categories",
      label: "Danh mục",
      icon: "▧",
    },
    {
      to: "/tags",
      label: "Thẻ khóa học",
      icon: "◇",
    },
    {
      to: "/instructors",
      label: "Giảng viên",
      icon: "♙",
    },
    {
      to: "/enrollments",
      label: "Đăng ký học",
      icon: "▣",
    },
    {
      to: "/manage-orders",
      label: "Quản lý đơn hàng",
      icon: "▤",
    },
    {
      to: "/profile",
      label: "Tài khoản",
      icon: "◉",
    },
  ],

  instructor: [
    {
      to: "/dashboard",
      label: "Tổng quan",
      icon: "▦",
    },
    {
      to: "/my-courses",
      label: "Khóa học của tôi",
      icon: "▤",
    },
    {
      to: "/courses/new",
      label: "Tạo khóa học",
      icon: "+",
    },
    {
      to: "/categories",
      label: "Danh mục",
      icon: "▧",
    },
    {
      to: "/profile",
      label: "Tài khoản",
      icon: "◉",
    },
  ],

  student: [
    {
      to: "/dashboard",
      label: "Tổng quan",
      icon: "▦",
    },
    {
      to: "/courses",
      label: "Khám phá khóa học",
      icon: "▤",
    },
    {
      to: "/my-learning",
      label: "Khóa học của tôi",
      icon: "▣",
    },
    {
      to: "/cart",
      label: "Giỏ hàng",
      icon: "🛒",
    },
    {
      to: "/orders",
      label: "Đơn hàng của tôi",
      icon: "▤",
    },
    {
      to: "/wishlist",
      label: "Yêu thích",
      icon: "♡",
    },
    {
      to: "/categories",
      label: "Danh mục",
      icon: "▧",
    },
    {
      to: "/profile",
      label: "Tài khoản",
      icon: "◉",
    },
  ],
};

// ============================================================
// HELPER: TIÊU ĐỀ TRANG
// ============================================================

const getPageTitle = (pathname, menu) => {
  const matchedItem = menu.find(
    (item) => item.to === pathname
  );

  if (matchedItem) {
    return matchedItem.label;
  }

  if (pathname.includes("/edit")) {
    return "Chỉnh sửa khóa học";
  }

  if (pathname.startsWith("/manage-orders")) {
    return "Quản lý đơn hàng";
  }

  if (pathname.startsWith("/orders")) {
    return "Đơn hàng";
  }

  if (pathname === "/cart") {
    return "Giỏ hàng";
  }

  if (pathname === "/wishlist") {
    return "Yêu thích";
  }

  if (pathname.startsWith("/learn/")) {
    return "Nội dung khóa học";
  }

  if (pathname.startsWith("/courses/")) {
    return "Chi tiết khóa học";
  }

  return "CGNdemy";
};

// ============================================================
// LAYOUT
// ============================================================

export default function Layout() {
  const { user, logout } = useAuth();

  const navigate = useNavigate();
  const location = useLocation();

  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  // ----------------------------------------------------------
  // ĐĂNG XUẤT
  // ----------------------------------------------------------

  const handleLogout = async () => {
    if (loggingOut) return;

    setLoggingOut(true);

    try {
      await logout();
    } catch (error) {
      // AuthProvider vẫn xóa token trong finally.
      // Đảm bảo người dùng luôn quay về trang đăng nhập.
      console.error(
        "Logout request failed:",
        error
      );
    } finally {
      setMenuOpen(false);
      setLoggingOut(false);

      navigate("/login", {
        replace: true,
      });
    }
  };

  // ----------------------------------------------------------
  // GIAO DIỆN KHÁCH CHƯA ĐĂNG NHẬP
  // ----------------------------------------------------------

  if (!user) {
    return (
      <div className="auth-shell">
        <header className="auth-topbar">
          <NavLink
            to="/"
            className="brand cgn-auth-brand"
          >
            <span className="cgn-auth-brand-icon">
              <GraduationCap
                size={24}
                strokeWidth={2.2}
              />
            </span>

            <span className="cgn-auth-brand-name">
              CGN<span>demy</span>
            </span>
          </NavLink>

          <div className="auth-top-actions">
            <NavLink
              to="/login"
              className="auth-nav-link"
            >
              Đăng nhập
            </NavLink>

            <NavLink
              to="/register"
              className="btn btn-primary"
            >
              Tạo tài khoản
            </NavLink>
          </div>
        </header>

        <main className="auth-main">
          <Outlet />
        </main>
      </div>
    );
  }

  // ----------------------------------------------------------
  // GIAO DIỆN NGƯỜI DÙNG ĐÃ ĐĂNG NHẬP
  // ----------------------------------------------------------

  const menu = menuByRole[user.role] || [];

  const pageTitle = getPageTitle(
    location.pathname,
    menu
  );

  const roleLabel =
    ROLE_LABELS[user.role] || user.role;

  const firstLetter = (
    user.fullName || "U"
  )
    .charAt(0)
    .toUpperCase();

  return (
    <div className="app-shell">
      {/* ============================================= */}
      {/* MOBILE MENU OVERLAY */}
      {/* ============================================= */}

      {menuOpen && (
        <button
          type="button"
          className="sidebar-scrim"
          aria-label="Đóng menu"
          onClick={() => setMenuOpen(false)}
        />
      )}

      {/* ============================================= */}
      {/* SIDEBAR */}
      {/* ============================================= */}

      <aside
        className={`sidebar ${
          menuOpen ? "sidebar-open" : ""
        }`}
      >
        {/* LOGO */}

        <NavLink
          to="/dashboard"
          className="brand sidebar-brand"
          onClick={() => setMenuOpen(false)}
        >
          <span className="brand-mark">
            C
          </span>

          <span>
            CGN<span>demy</span>
          </span>
        </NavLink>

        {/* WORKSPACE LABEL */}

        <div className="workspace-label">
          KHÔNG GIAN LÀM VIỆC
        </div>

        {/* NAVIGATION */}

        <nav className="sidebar-nav">
          {menu.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end
              onClick={() =>
                setMenuOpen(false)
              }
              className={({ isActive }) =>
                `sidebar-link ${
                  isActive ? "active" : ""
                }`
              }
            >
              <span className="sidebar-icon">
                {item.icon}
              </span>

              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        {/* SIDEBAR BOTTOM */}

        <div className="sidebar-bottom">
          <div className="sidebar-help">
            <div className="help-icon">
              ?
            </div>

            <div>
              <strong>
                Cần hỗ trợ?
              </strong>

              <small>
                Trung tâm trợ giúp
              </small>
            </div>
          </div>

          <button
            type="button"
            className="sidebar-logout"
            onClick={handleLogout}
            disabled={loggingOut}
          >
            <span>↪</span>

            {loggingOut
              ? "Đang đăng xuất..."
              : "Đăng xuất"}
          </button>
        </div>
      </aside>

      {/* ============================================= */}
      {/* MAIN CONTENT */}
      {/* ============================================= */}

      <div className="main-column">
        {/* TOPBAR */}

        <header className="app-topbar">
          <button
            type="button"
            className="mobile-menu-button"
            onClick={() =>
              setMenuOpen(true)
            }
            aria-label="Mở menu"
          >
            ☰
          </button>

          {/* BREADCRUMB */}

          <div className="breadcrumb">
            <span>Workspace</span>

            <b>/</b>

            <strong>
              {pageTitle}
            </strong>
          </div>

          {/* USER INFORMATION */}

          <div className="topbar-profile">
            <div className="topbar-avatar">
              {firstLetter}
            </div>

            <div className="topbar-user-info">
              <strong>
                {user.fullName}
              </strong>

              <span>
                {roleLabel}
              </span>
            </div>
          </div>
        </header>

        {/* PAGE */}

        <main className="page-content">
          <Outlet />
        </main>

        {/* FOOTER */}

        <footer className="app-footer">
          © {new Date().getFullYear()} CGNdemy
          {" · "}
          Nền tảng học tập trực tuyến
        </footer>
      </div>
    </div>
  );
}
