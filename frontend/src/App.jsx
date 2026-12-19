import { BrowserRouter, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import ProtectedRoute from "./components/ProtectedRoute";
import AuthProvider from "./context/AuthProvider";
import ChatProvider from "./context/ChatProvider";

import CategoriesPage from "./pages/CategoriesPage";
import TagsPage from "./pages/TagsPage";
import InstructorsPage from "./pages/InstructorsPage";
import StudentsPage from "./pages/StudentsPage";
import CourseDetailPage from "./pages/CourseDetailPage";
import CourseFormPage from "./pages/CourseFormPage";
import CoursesPage from "./pages/CoursesPage";
import LoginPage from "./pages/LoginPage";
import ProfilePage from "./pages/ProfilePage";
import RegisterPage from "./pages/RegisterPage";
import VerifyEmailPage from "./pages/VerifyEmailPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import DashboardPage from "./pages/DashboardPage";
import HomePage from "./pages/HomePage";
import DiscoveryPage from "./pages/DiscoveryPage";
import MyLearningPage from "./pages/MyLearningPage";
import LearnCoursePage from "./pages/LearnCoursePage";
import LessonPreviewPage from "./pages/LessonPreviewPage";
import EnrollmentsPage from "./pages/EnrollmentsPage";
import CartPage from "./pages/CartPage";
import WishlistPage from "./pages/WishlistPage";
import OrdersPage from "./pages/OrdersPage";
import AdminOrdersPage from "./pages/AdminOrdersPage";
import PaymentHistoryPage from "./pages/PaymentHistoryPage";
import PaymentResultPage from "./pages/PaymentResultPage";
import BecomeInstructorPage from "./pages/BecomeInstructorPage";
import InstructorStudentsPage from "./pages/InstructorStudentsPage";
import MessagesPage from "./pages/MessagesPage";

export function AppRoutes() {
  return (
    <Routes>
      {/* Trang công khai */}
      <Route path="/" element={<HomePage />} />
      <Route path="/become-instructor" element={<BecomeInstructorPage />} />

      <Route element={<Layout />}>
        {/* Đăng nhập, đăng ký */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />

        {/* Khám phá và xem chi tiết khóa học */}
        <Route path="/courses" element={<DiscoveryPage />} />
        <Route path="/courses/:id" element={<CourseDetailPage />} />
        <Route path="/courses/:id/preview/:sectionId/:lessonId" element={<LessonPreviewPage />} />

        {/* Các trang yêu cầu đăng nhập */}
        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/watch/:courseId/:sectionId/:lessonId" element={<LearnCoursePage />} />
        </Route>

        {/* Nhắn tin giữa Giảng viên và Học viên */}
        <Route element={<ProtectedRoute roles={["instructor", "student"]} />}>
          <Route path="/messages" element={<MessagesPage />} />
        </Route>

        {/* Student */}
        <Route element={<ProtectedRoute roles={["student"]} />}>
          <Route path="/cart" element={<CartPage />} />
          <Route path="/wishlist" element={<WishlistPage />} />
          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/orders/:id" element={<OrdersPage />} />
          <Route path="/payments" element={<PaymentHistoryPage />} />
          <Route path="/payments/:id" element={<PaymentHistoryPage />} />
          <Route path="/payment/result" element={<PaymentResultPage />} />
          <Route path="/payment/success" element={<PaymentResultPage />} />
          <Route path="/payment/cancel" element={<PaymentResultPage />} />
          <Route path="/my-learning" element={<MyLearningPage />} />
          <Route path="/learn/:courseId" element={<LearnCoursePage />} />
        </Route>

        {/* Admin: quản lý và xem nội dung */}
        <Route element={<ProtectedRoute roles={["admin"]} />}>
          <Route path="/categories" element={<CategoriesPage />} />
          <Route path="/enrollments" element={<EnrollmentsPage />} />
          <Route path="/manage-orders" element={<AdminOrdersPage />} />
          <Route path="/manage-orders/:id" element={<AdminOrdersPage />} />
          <Route path="/manage-courses" element={<CoursesPage />} />
          <Route path="/tags" element={<TagsPage />} />
          <Route path="/instructors" element={<InstructorsPage />} />
          <Route path="/students" element={<StudentsPage />} />
        </Route>

        {/* Instructor: quản lý khóa học và học viên */}
        <Route element={<ProtectedRoute roles={["instructor"]} />}>
          <Route path="/my-courses" element={<CoursesPage mine />} />
          <Route path="/courses/new" element={<CourseFormPage />} />
          <Route path="/courses/:id/edit" element={<CourseFormPage />} />
          <Route path="/my-courses/:courseId/students" element={<InstructorStudentsPage />} />
        </Route>

        {/* Trang không tồn tại */}
        <Route path="*" element={<p className="muted center">Không tìm thấy trang.</p>} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ChatProvider>
          <AppRoutes />
        </ChatProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
