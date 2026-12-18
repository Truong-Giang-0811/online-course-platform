import { useState } from "react";
import { Smartphone } from "lucide-react";
import { getErrorMessage } from "../api/client";
import { authApi } from "../api/services";
import { useAuth } from "../context/auth-context";
import Alert from "./Alert";

// Bật/tắt xác thực 2 lớp bằng ứng dụng Google Authenticator (TOTP).
export default function TwoFactorSettings() {
  const { user, reloadUser } = useAuth();
  const enabled = Boolean(user?.twoFactorEnabled);

  const [setup, setSetup] = useState(null);
  const [code, setCode] = useState("");
  const [backupCodes, setBackupCodes] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (action) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(getErrorMessage(err, "Đã xảy ra lỗi."));
    } finally {
      setBusy(false);
    }
  };

  const startSetup = () =>
    run(async () => {
      const result = await authApi.setupTwoFactor();
      setSetup(result.data);
      setCode("");
    });

  const enable = (event) => {
    event.preventDefault();
    run(async () => {
      const result = await authApi.enableTwoFactor(code.trim());
      setBackupCodes(result.data.backupCodes);
      setSetup(null);
      setCode("");
      await reloadUser();
    });
  };

  const disable = (event) => {
    event.preventDefault();
    if (!window.confirm("Tắt xác thực 2 lớp sẽ làm tài khoản kém an toàn hơn. Tiếp tục?")) return;
    run(async () => {
      await authApi.disableTwoFactor(code.trim());
      setCode("");
      setBackupCodes([]);
      await reloadUser();
    });
  };

  return (
    <section className="profile-card profile-security profile-2fa">
      <div className="profile-section-title">
        <span className="profile-section-icon">
          <Smartphone size={20} />
        </span>
        <div>
          <h2>Xác thực 2 lớp (2FA)</h2>
          <p>
            {enabled
              ? "Đang bật: mỗi lần đăng nhập cần thêm mã từ ứng dụng xác thực."
              : "Đang tắt: bật để đăng nhập cần thêm mã 6 số từ điện thoại."}
          </p>
        </div>
      </div>

      <Alert>{error}</Alert>

      {backupCodes.length > 0 && (
        <div>
          <p>
            <strong>Mã dự phòng</strong> — chỉ hiện một lần. Lưu ở nơi an toàn;
            mỗi mã dùng được một lần khi mất điện thoại.
          </p>
          <pre style={{ userSelect: "all", lineHeight: 1.8 }}>{backupCodes.join("\n")}</pre>
          <button type="button" className="profile-show-password" onClick={() => setBackupCodes([])}>
            Tôi đã lưu mã dự phòng
          </button>
        </div>
      )}

      {!enabled && !setup && (
        <button type="button" className="profile-password-submit" disabled={busy} onClick={startSetup}>
          <Smartphone size={17} />
          {busy ? "Đang tạo mã QR..." : "Bật xác thực 2 lớp"}
        </button>
      )}

      {!enabled && setup && (
        <form onSubmit={enable}>
          <p>1. Mở Google Authenticator (hoặc Microsoft Authenticator) và quét mã QR:</p>
          <img src={setup.qrCodeDataUrl} alt="Mã QR xác thực 2 lớp" width={180} height={180} />
          <p>
            Không quét được? Nhập khóa thủ công:{" "}
            <code style={{ wordBreak: "break-all", userSelect: "all" }}>{setup.secret}</code>
          </p>
          <label>
            2. Nhập mã 6 số đang hiện trong ứng dụng
            <div className="profile-password-field">
              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                required
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
              />
            </div>
          </label>
          <button type="submit" className="profile-password-submit" disabled={busy || code.length !== 6}>
            {busy ? "Đang kiểm tra..." : "Xác nhận và bật"}
          </button>
          <button type="button" className="profile-show-password" onClick={() => setSetup(null)}>
            Hủy
          </button>
        </form>
      )}

      {enabled && (
        <form onSubmit={disable}>
          <label>
            Nhập mã 6 số hoặc mã dự phòng để tắt
            <div className="profile-password-field">
              <input
                autoComplete="one-time-code"
                maxLength={20}
                required
                value={code}
                onChange={(event) => setCode(event.target.value)}
              />
            </div>
          </label>
          <button type="submit" className="profile-logout-button" disabled={busy || !code.trim()}>
            {busy ? "Đang tắt..." : "Tắt xác thực 2 lớp"}
          </button>
        </form>
      )}
    </section>
  );
}
