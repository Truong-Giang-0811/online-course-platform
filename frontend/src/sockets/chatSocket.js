import { io } from "socket.io-client";
import { tokenStorage, refreshTokens } from "../api/client";

const getSocketUrl = () => {
  const socketUrl = import.meta.env.VITE_SOCKET_URL;

  if (socketUrl) return socketUrl;

  const apiUrl = import.meta.env.VITE_API_URL;

  if (apiUrl && /^https?:\/\//i.test(apiUrl)) {
    return new URL(apiUrl).origin;
  }

  return window.location.origin;
};

export function createChatSocket() {
  let destroyed = false;
  let refreshing = false;

  const socket = io(getSocketUrl(), {
    autoConnect: false,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    timeout: 10000,
    auth: (callback) => {
      callback({ token: tokenStorage.getAccess() || "" });
    },
  });

  const reconnectWithFreshToken = async () => {
    if (destroyed || refreshing || !tokenStorage.getRefresh()) return;

    refreshing = true;

    try {
      await refreshTokens();

      if (!destroyed) {
        socket.disconnect();
        socket.connect();
      }
    } catch (error) {
      console.error("Không thể làm mới kết nối chat:", error);
    } finally {
      refreshing = false;
    }
  };

  const handleConnectError = (error) => {
    if (error.message === "UNAUTHORIZED") {
      void reconnectWithFreshToken();
    }
  };

  const handleReauth = () => {
    void reconnectWithFreshToken();
  };

  socket.on("connect_error", handleConnectError);
  socket.on("chat:reauth", handleReauth);

  const destroy = () => {
    destroyed = true;
    socket.removeAllListeners();
    socket.disconnect();
  };

  return { socket, destroy };
}