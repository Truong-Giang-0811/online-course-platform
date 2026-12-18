
import { useEffect, useState } from "react";
import {
  useNavigate,
} from "react-router-dom";
import {
  CheckCircle2,
  Camera,
  KeyRound,
  LogOut,
  Save,
  ShieldCheck,
  UserRound,
  BriefcaseBusiness,
  Eye,
  EyeOff,
  RefreshCw,
} from "lucide-react";

import {
  getErrorMessage,
  tokenStorage,
} from "../api/client";

import { profileApi } from "../api/services";
import { useAuth } from "../context/auth-context";
import { ROLE_LABELS } from "../utils/constants";
import Alert from "../components/Alert";
import TwoFactorSettings from "../components/TwoFactorSettings";

import "./ProfilePage.css";

const emptyForm = {
  fullName: "",
  avatarUrl: "",
  phone: "",
  expertise: "",
  experienceYears: "0",
  experienceLabel: "",
  proposedCourse: "",
  biography: "",
  portfolioUrl: "",
};

const emptyPasswords = {
  currentPassword: "",
  newPassword: "",
  confirmPassword: "",
};

const experienceOptions = [
  "",
  "Dưới 1 năm",
  "1 - 3 năm",
  "3 - 5 năm",
  "Trên 5 năm",
];

const makeForm = (data) => ({
  fullName: data.user?.fullName || "",
  avatarUrl: data.user?.avatarUrl || "",
  phone: data.instructorProfile?.phone || "",
  expertise:
    (data.instructorProfile?.expertise || [])
      .join(", "),
  experienceYears: String(
    data.instructorProfile?.experienceYears ?? 0
  ),
  experienceLabel:
    data.instructorProfile?.experienceLabel || "",
  proposedCourse:
    data.instructorProfile?.proposedCourse || "",
  biography:
    data.instructorProfile?.biography || "",
  portfolioUrl:
    data.instructorProfile?.portfolioUrl || "",
});

const formatDate = (date) => {
  if (!date) return "Chưa có thông tin";

  const value = new Date(date);

  if (Number.isNaN(value.getTime())) {
    return "Chưa có thông tin";
  }

  return value.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
};

export default function ProfilePage() {
  const { logoutAll } = useAuth();
  const navigate = useNavigate();

  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState(emptyForm);

  const [passwords, setPasswords] =
    useState(emptyPasswords);

  const [showPasswords, setShowPasswords] =
    useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [changingPassword, setChangingPassword] =
    useState(false);
  const [loggingOut, setLoggingOut] =
    useState(false);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [passwordError, setPasswordError] =
    useState("");

  // ==========================================================
  // LOAD PROFILE
  // ==========================================================

  useEffect(() => {
    let cancelled = false;

    const loadProfile = async () => {
      setLoading(true);
      setError("");

      try {
        const response = await profileApi.get();

        if (cancelled) return;

        setProfile(response.data);
        setForm(makeForm(response.data));
      } catch (err) {
        if (!cancelled) {
          setError(
            getErrorMessage(
              err,
              "Không thể tải thông tin tài khoản."
            )
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadProfile();

    return () => {
      cancelled = true;
    };
  }, []);

  // ==========================================================
  // UPDATE FIELDS
  // ==========================================================

  const updateField = (field, value) => {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));

    setNotice("");
  };

  const updatePassword = (field, value) => {
    setPasswords((previous) => ({
      ...previous,
      [field]: value,
    }));

    setPasswordError("");
  };

  // ==========================================================
  // SAVE PROFILE
  // ==========================================================

  const handleSaveProfile = async (event) => {
    event.preventDefault();

    if (!profile || saving) return;

    setError("");
    setNotice("");

    const fullName = form.fullName.trim();

    if (
      fullName.length < 2 ||
      fullName.length > 120
    ) {
      setError(
        "Họ tên phải có từ 2 đến 120 ký tự."
      );
      return;
    }

    const payload = {
      fullName,
      avatarUrl: form.avatarUrl.trim(),
    };

    if (profile.user.role === "instructor") {
      const experienceYears = Number(
        form.experienceYears
      );

      if (
        form.experienceYears.trim() === "" ||
        !Number.isInteger(experienceYears) ||
        experienceYears < 0 ||
        experienceYears > 80
      ) {
        setError(
          "Số năm kinh nghiệm phải từ 0 đến 80."
        );
        return;
      }

      payload.phone = form.phone.trim();

      payload.expertise = form.expertise
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);

      payload.experienceYears = experienceYears;

      payload.experienceLabel =
        form.experienceLabel;

      payload.proposedCourse =
        form.proposedCourse.trim();

      payload.biography = form.biography.trim();

      payload.portfolioUrl =
        form.portfolioUrl.trim();
    }

    setSaving(true);

    try {
      const response = await profileApi.update(
        payload
      );

      setProfile(response.data);
      setForm(makeForm(response.data));

      setNotice(
        response.message ||
          "Cập nhật hồ sơ thành công."
      );
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          "Không thể lưu thông tin tài khoản."
        )
      );
    } finally {
      setSaving(false);
    }
  };

  // ==========================================================
  // CHANGE PASSWORD
  // ==========================================================

  const handleChangePassword = async (event) => {
    event.preventDefault();

    if (changingPassword) return;

    setPasswordError("");
    setNotice("");

    if (
      !passwords.currentPassword ||
      !passwords.newPassword
    ) {
      setPasswordError(
        "Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới."
      );
      return;
    }

    if (
      passwords.newPassword.length < 8 ||
      passwords.newPassword.length > 72
    ) {
      setPasswordError(
        "Mật khẩu mới phải có từ 8 đến 72 ký tự."
      );
      return;
    }

    if (
      passwords.newPassword !==
      passwords.confirmPassword
    ) {
      setPasswordError(
        "Xác nhận mật khẩu mới không khớp."
      );
      return;
    }

    if (
      passwords.newPassword ===
      passwords.currentPassword
    ) {
      setPasswordError(
        "Mật khẩu mới phải khác mật khẩu hiện tại."
      );
      return;
    }

    setChangingPassword(true);

    try {
      await profileApi.changePassword({
        currentPassword:
          passwords.currentPassword,
        newPassword:
          passwords.newPassword,
      });

      setPasswords(emptyPasswords);

      // Backend đã thu hồi refresh token.
      // Xóa phiên trên trình duyệt và tải lại ứng dụng
      // để AuthProvider khởi tạo ở trạng thái chưa đăng nhập.
      tokenStorage.clear();

      window.alert(
        "Đổi mật khẩu thành công! Vui lòng đăng nhập lại bằng mật khẩu mới."
      );

      window.location.replace("/login");
    } catch (err) {
      setPasswordError(
        getErrorMessage(
          err,
          "Không thể đổi mật khẩu."
        )
      );
    } finally {
      setChangingPassword(false);
    }
  };

  // ==========================================================
  // LOGOUT ALL
  // ==========================================================

  const handleLogoutAll = async () => {
    if (loggingOut) return;

    const confirmed = window.confirm(
      "Bạn có chắc muốn đăng xuất khỏi tất cả phiên đăng nhập?"
    );

    if (!confirmed) return;

    setLoggingOut(true);
    setError("");

    try {
      await logoutAll();

      navigate("/login", {
        replace: true,
      });
    } catch (err) {
      // AuthProvider xóa token trong finally.
      setError(
        getErrorMessage(
          err,
          "Không thể hoàn tất yêu cầu đăng xuất."
        )
      );

      navigate("/login", {
        replace: true,
      });
    } finally {
      setLoggingOut(false);
    }
  };

  // ==========================================================
  // RENDER
  // ==========================================================

  if (loading) {
    return (
      <div className="profile-page">
        <div className="profile-loading">
          <RefreshCw
            size={24}
            className="profile-spin"
          />
          <p>Đang tải thông tin tài khoản...</p>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="profile-page">
        <div className="profile-card">
          <h1>Hồ sơ cá nhân</h1>
          <Alert>
            {error ||
              "Không thể tải thông tin tài khoản."}
          </Alert>

          <button
            type="button"
            className="btn"
            onClick={() => window.location.reload()}
          >
            Thử lại
          </button>
        </div>
      </div>
    );
  }

  const currentUser = profile.user;
  const isInstructor = currentUser.role === "instructor";
  const isAdmin = currentUser.role === "admin";

  const roleLabel =
    ROLE_LABELS[currentUser.role] ||
    currentUser.role;

  const initials = (currentUser.fullName || "U")
    .trim()
    .charAt(0)
    .toUpperCase();

  return (
    <div className={`profile-page ${isAdmin ? "profile-admin" : "profile-learning"}`}>
      {/* HEADER */}
      <section className="profile-heading">
        <div>
          <span className="profile-eyebrow">
            CGNDEMY ACCOUNT
          </span>

          <h1>Tài khoản của tôi</h1>

          <p>
            Quản lý thông tin cá nhân và bảo mật
            tài khoản của bạn trên CGNdemy.
          </p>
        </div>

        <div className="profile-heading-icon">
          <UserRound size={28} />
        </div>
      </section>

      <Alert type="success">{notice}</Alert>
      <Alert>{error}</Alert>

      {/* PROFILE SUMMARY */}
      <section className="profile-card profile-summary">
        <div className="profile-avatar-wrap">
          {currentUser.avatarUrl ? (
            <img
              className="profile-avatar"
              src={currentUser.avatarUrl}
              alt="Ảnh đại diện"
              onError={(event) => {
                event.currentTarget.style.display =
                  "none";
              }}
            />
          ) : null}

          {!currentUser.avatarUrl && (
            <span className="profile-avatar-fallback">
              {initials}
            </span>
          )}
        </div>

        <div className="profile-summary-info">
          <h2>{currentUser.fullName}</h2>

          <p>{currentUser.email}</p>

          <div className="profile-badges">
            <span className="profile-role-badge">
              {roleLabel}
            </span>

            <span className={`profile-status-badge ${currentUser.status === "active" ? "active" : "inactive"}`}>
              <CheckCircle2 size={15} />
              {currentUser.status === "active"
                ? "Đang hoạt động"
                : "Đã khóa"}
            </span>
          </div>
        </div>

        <div className="profile-joined">
          <span>Tham gia từ</span>
          <strong>
            {formatDate(currentUser.createdAt)}
          </strong>
        </div>
      </section>

      <div className="profile-content">
        <div className="profile-main">
          {/* PERSONAL INFORMATION */}
          <form
            className="profile-card profile-edit-form"
            onSubmit={handleSaveProfile}
          >
            <div className="profile-section-title">
              <span className="profile-section-icon">
                <UserRound size={20} />
              </span>

              <div>
                <h2>Thông tin cá nhân</h2>
                <p>
                  Cập nhật thông tin hiển thị trên
                  hệ thống.
                </p>
              </div>
            </div>

            <div className="profile-fields">
              <label>
                Họ và tên
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={form.fullName}
                  onChange={(event) =>
                    updateField(
                      "fullName",
                      event.target.value
                    )
                  }
                />
              </label>

              <label>
                Email
                <input
                  type="email"
                  value={currentUser.email}
                  disabled
                />
                <small>
                  Email đăng nhập hiện không thể thay đổi.
                </small>
              </label>

              <label className="profile-full-field">
                <span className="profile-field-caption">
                  <Camera size={15} />
                  URL ảnh đại diện
                </span>

                <input
                  type="url"
                  maxLength={2048}
                  value={form.avatarUrl}
                  onChange={(event) =>
                    updateField(
                      "avatarUrl",
                      event.target.value
                    )
                  }
                  placeholder="https://example.com/avatar.jpg"
                />

                <small>
                  Dán đường dẫn ảnh HTTPS để sử dụng
                  làm ảnh đại diện.
                </small>
              </label>
            </div>

            {/* INSTRUCTOR INFORMATION */}
            {isInstructor && (
              <div className="profile-instructor-section">
                <div className="profile-section-title">
                  <span className="profile-section-icon">
                    <BriefcaseBusiness size={20} />
                  </span>

                  <div>
                    <h2>Hồ sơ giảng viên</h2>
                    <p>
                      Những thông tin chuyên môn bạn
                      đã cung cấp khi đăng ký.
                    </p>
                  </div>
                </div>

                {!profile.instructorProfile && (
                  <Alert>
                    Không tìm thấy hồ sơ giảng viên.
                    Vui lòng liên hệ quản trị viên.
                  </Alert>
                )}

                <div className="profile-fields">
                  <label>
                    Số điện thoại
                    <input
                      type="tel"
                      maxLength={16}
                      value={form.phone}
                      onChange={(event) =>
                        updateField(
                          "phone",
                          event.target.value
                        )
                      }
                      placeholder="Nhập số điện thoại"
                    />
                  </label>

                  <label>
                    Mức kinh nghiệm
                    <select
                      value={form.experienceLabel}
                      onChange={(event) =>
                        updateField(
                          "experienceLabel",
                          event.target.value
                        )
                      }
                    >
                      {experienceOptions.map(
                        (option) => (
                          <option
                            key={option}
                            value={option}
                          >
                            {option ||
                              "Chưa cập nhật"}
                          </option>
                        )
                      )}
                    </select>
                  </label>

                  <label>
                    Số năm kinh nghiệm
                    <input
                      type="number"
                      min={0}
                      max={80}
                      step={1}
                      value={form.experienceYears}
                      onChange={(event) =>
                        updateField(
                          "experienceYears",
                          event.target.value
                        )
                      }
                    />
                  </label>

                  <label>
                    Chuyên môn
                    <input
                      type="text"
                      value={form.expertise}
                      onChange={(event) =>
                        updateField(
                          "expertise",
                          event.target.value
                        )
                      }
                      placeholder="Node.js, React, thiết kế..."
                    />
                    <small>
                      Phân tách nhiều chuyên môn bằng
                      dấu phẩy.
                    </small>
                  </label>

                  <label className="profile-full-field">
                    Khóa học dự kiến
                    <input
                      type="text"
                      maxLength={180}
                      value={form.proposedCourse}
                      onChange={(event) =>
                        updateField(
                          "proposedCourse",
                          event.target.value
                        )
                      }
                    />
                  </label>

                  <label className="profile-full-field">
                    Portfolio hoặc website cá nhân
                    <input
                      type="url"
                      maxLength={2048}
                      value={form.portfolioUrl}
                      onChange={(event) =>
                        updateField(
                          "portfolioUrl",
                          event.target.value
                        )
                      }
                      placeholder="https://..."
                    />
                  </label>

                  <label className="profile-full-field">
                    Giới thiệu bản thân
                    <textarea
                      rows={5}
                      maxLength={5000}
                      value={form.biography}
                      onChange={(event) =>
                        updateField(
                          "biography",
                          event.target.value
                        )
                      }
                      placeholder="Giới thiệu chuyên môn, kinh nghiệm và định hướng giảng dạy..."
                    />
                  </label>
                </div>
              </div>
            )}

            <div className="profile-form-footer">
              <button
                type="submit"
                className="profile-save-button"
                disabled={
                  saving ||
                  (isInstructor &&
                    !profile.instructorProfile)
                }
              >
                <Save size={18} />
                {saving
                  ? "Đang lưu thay đổi..."
                  : "Lưu thay đổi"}
              </button>
            </div>
          </form>
        </div>

        {/* SECURITY */}
        <aside className="profile-side">
          <section className="profile-card profile-security">
            <div className="profile-section-title">
              <span className="profile-section-icon">
                <KeyRound size={20} />
              </span>

              <div>
                <h2>Bảo mật tài khoản</h2>
                <p>
                  Thay đổi mật khẩu để bảo vệ tài khoản.
                </p>
              </div>
            </div>

            <form onSubmit={handleChangePassword}>
              <label>
                Mật khẩu hiện tại
                <div className="profile-password-field">
                  <input
                    type={
                      showPasswords
                        ? "text"
                        : "password"
                    }
                    autoComplete="current-password"
                    required
                    value={
                      passwords.currentPassword
                    }
                    onChange={(event) =>
                      updatePassword(
                        "currentPassword",
                        event.target.value
                      )
                    }
                  />
                </div>
              </label>

              <label>
                Mật khẩu mới
                <div className="profile-password-field">
                  <input
                    type={
                      showPasswords
                        ? "text"
                        : "password"
                    }
                    autoComplete="new-password"
                    required
                    minLength={8}
                    maxLength={72}
                    value={passwords.newPassword}
                    onChange={(event) =>
                      updatePassword(
                        "newPassword",
                        event.target.value
                      )
                    }
                  />
                </div>
              </label>

              <label>
                Xác nhận mật khẩu mới
                <div className="profile-password-field">
                  <input
                    type={
                      showPasswords
                        ? "text"
                        : "password"
                    }
                    autoComplete="new-password"
                    required
                    value={
                      passwords.confirmPassword
                    }
                    onChange={(event) =>
                      updatePassword(
                        "confirmPassword",
                        event.target.value
                      )
                    }
                  />
                </div>
              </label>

              <button
                type="button"
                className="profile-show-password"
                onClick={() =>
                  setShowPasswords((value) => !value)
                }
              >
                {showPasswords ? (
                  <EyeOff size={16} />
                ) : (
                  <Eye size={16} />
                )}

                {showPasswords
                  ? "Ẩn mật khẩu"
                  : "Hiển thị mật khẩu"}
              </button>

              <Alert>{passwordError}</Alert>

              <button
                type="submit"
                className="profile-password-submit"
                disabled={changingPassword}
              >
                <KeyRound size={17} />

                {changingPassword
                  ? "Đang đổi mật khẩu..."
                  : "Đổi mật khẩu"}
              </button>
            </form>
          </section>

          <TwoFactorSettings />

          <section className="profile-card profile-session">
            <div className="profile-section-title">
              <span className="profile-section-icon">
                <ShieldCheck size={20} />
              </span>

              <div>
                <h2>Phiên đăng nhập</h2>
                <p>
                  Quản lý các thiết bị đang sử dụng
                  tài khoản này.
                </p>
              </div>
            </div>

            <p>
              Đăng xuất khỏi tất cả phiên sẽ thu hồi
              các refresh token và đưa bạn về trang
              đăng nhập.
            </p>

            <button
              type="button"
              className="profile-logout-button"
              disabled={loggingOut}
              onClick={handleLogoutAll}
            >
              <LogOut size={18} />

              {loggingOut
                ? "Đang đăng xuất..."
                : "Đăng xuất tất cả phiên"}
            </button>
          </section>
        </aside>
      </div>
    </div>
  );
}
