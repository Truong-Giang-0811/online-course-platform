import { io } from "socket.io-client";
import { tokenStorage, refreshTokens } from "../api/client";

const getSocketUrl = () => {
  const socketUrl = import.meta.env.VITE_SOCKET_URL;

  if (socketUrl) return socketUrl.replace(/\/+$/, "");

  const apiUrl = import.meta.env.VITE_API_URL;

  if (apiUrl && /^https?:\/\//i.test(apiUrl)) {
    return new URL(apiUrl).origin;
  }

  return undefined;
};

export const createChatSocket = () => {
  let disposed = false;
  let refreshing = false;
  let refreshAttempted = false;

  const socket = io(getSocketUrl(), {
    path: "/socket.io",
    autoConnect: false,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10000,
    timeout: 10000,

    auth: (callback) => {
      callback({
        token: tokenStorage.getAccess(),
      });
    },
  });

  const reconnectWithNewToken = async () => {
    if (disposed || refreshing || refreshAttempted) return;
    if (!tokenStorage.getRefresh()) return;

    refreshing = true;
    refreshAttempted = true;

    try {
      await refreshTokens();

      if (disposed) return;

      socket.disconnect();
      socket.connect();
    } catch (error) {
      console.error("Không thể xác thực lại Socket.IO:", error.message);
    } finally {
      refreshing = false;
    }
  };

  socket.on("connect", () => {
    refreshAttempted = false;
  });

  socket.on("connect_error", (error) => {
    if (error.message === "UNAUTHORIZED") {
      reconnectWithNewToken();
    }
  });

  socket.on("chat:reauth", reconnectWithNewToken);

  socket.on("disconnect", (reason) => {
    if (reason === "io server disconnect" && !disposed) {
      reconnectWithNewToken();
    }
  });

  const destroy = () => {
    disposed = true;
    socket.removeAllListeners();
    socket.disconnect();
  };

  return { socket, destroy };
};