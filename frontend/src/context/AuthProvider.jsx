
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  onSessionExpired,
  tokenStorage,
} from "../api/client";

import { authApi } from "../api/services";
import { AuthContext } from "./auth-context";

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null);

  const [loading, setLoading] = useState(() =>
    Boolean(
      tokenStorage.getAccess() ||
      tokenStorage.getRefresh()
    )
  );

  // Khôi phục phiên đăng nhập nếu đã có token.
  useEffect(() => {
    if (!loading) return;

    authApi
      .me()
      .then((res) => {
        setUser(res.data.user);
      })
      .catch(() => {
        tokenStorage.clear();
        setUser(null);
      })
      .finally(() => {
        setLoading(false);
      });

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Xử lý khi phiên đăng nhập hết hạn.
  useEffect(
    () => onSessionExpired(() => setUser(null)),
    []
  );

  // Chỉ sử dụng khi ĐĂNG NHẬP thành công.
  const handleLoginResult = useCallback((res) => {
    const {
      user: nextUser,
      accessToken,
      refreshToken,
    } = res.data;

    tokenStorage.set({
      accessToken,
      refreshToken,
    });

    setUser(nextUser);

    return nextUser;
  }, []);

  // ==========================================================
  // ĐĂNG NHẬP
  // Chung cho Student, Instructor, Admin
  // ==========================================================

  // Tài khoản bật 2FA: chưa có token, trả về { twoFactorRequired, twoFactorToken } để trang đăng nhập hỏi mã.
  const finishLogin = useCallback(
    (res) =>
      res.data.twoFactorRequired
        ? res.data
        : handleLoginResult(res),
    [handleLoginResult]
  );

  const login = useCallback(
    (email, password, captchaToken) =>
      authApi
        .login({ email, password, captchaToken })
        .then(finishLogin),
    [finishLogin]
  );

  const loginWithGoogle = useCallback(
    (credential) =>
      authApi
        .google({ credential })
        .then(finishLogin),
    [finishLogin]
  );

  const verifyTwoFactor = useCallback(
    (twoFactorToken, code) =>
      authApi
        .verifyTwoFactor({ twoFactorToken, code })
        .then(handleLoginResult),
    [handleLoginResult]
  );

  // Tải lại thông tin người dùng (ví dụ sau khi bật/tắt 2FA).
  const reloadUser = useCallback(
    () =>
      authApi.me().then((res) => {
        setUser(res.data.user);
        return res.data.user;
      }),
    []
  );

  // ==========================================================
  // ĐĂNG KÝ HỌC VIÊN
  // Không tự đăng nhập
  // ==========================================================

  const register = useCallback(
    async (fullName, email, password, captchaToken) => {
      const result = await authApi.register({
        fullName,
        email,
        password,
        captchaToken,
      });

      return result.data.user;
    },
    []
  );

  // ==========================================================
  // ĐĂNG KÝ GIẢNG VIÊN
  // Không tự đăng nhập, không cần Admin xét duyệt
  // ==========================================================

  const registerInstructor = useCallback(
    async (payload) => {
      const result =
        await authApi.registerInstructor(payload);

      return result.data.user;
    },
    []
  );

  // ==========================================================
  // ĐĂNG XUẤT
  // ==========================================================

  const logout = useCallback(async () => {
    try {
      await authApi.logout(
        tokenStorage.getRefresh()
      );
    } finally {
      tokenStorage.clear();
      setUser(null);
    }
  }, []);

  // ==========================================================
  // ĐĂNG XUẤT TẤT CẢ PHIÊN
  // ==========================================================

  const logoutAll = useCallback(async () => {
    try {
      await authApi.logoutAll();
    } finally {
      tokenStorage.clear();
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      login,
      loginWithGoogle,
      verifyTwoFactor,
      reloadUser,
      register,
      registerInstructor,
      logout,
      logoutAll,
    }),
    [
      user,
      loading,
      login,
      loginWithGoogle,
      verifyTwoFactor,
      reloadUser,
      register,
      registerInstructor,
      logout,
      logoutAll,
    ]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}
