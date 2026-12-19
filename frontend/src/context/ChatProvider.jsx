import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChatContext } from "./chat-context";
import { useAuth } from "./auth-context";
import { chatApi } from "../api/services";
import { createChatSocket } from "../sockets/chatSocket";

export default function ChatProvider({ children }) {
  const { user } = useAuth();

  const userId = String(user?._id || user?.id || "");
  const enabled = Boolean(userId && ["student", "instructor"].includes(user?.role));

  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const refreshRef = useRef(null);

  const refreshUnread = useCallback(() => {
    return refreshRef.current?.();
  }, []);

  useEffect(() => {
    setSocket(null);
    setConnected(false);
    setUnreadCount(0);

    if (!enabled) return;

    let disposed = false;
    let timer = null;
    let requestVersion = 0;

    const { socket: chatSocket, destroy } = createChatSocket();

    const loadUnread = async () => {
      const version = ++requestVersion;

      try {
        const result = await chatApi.unreadCount();

        if (!disposed && version === requestVersion) {
          setUnreadCount(Number(result.data?.unreadCount) || 0);
        }
      } catch (error) {
        if (!disposed) console.error("Không thể tải tin nhắn chưa đọc:", error);
      }
    };

    const scheduleUnread = () => {
      clearTimeout(timer);
      timer = setTimeout(loadUnread, 250);
    };

    refreshRef.current = loadUnread;

    const handleConnect = () => {
      setConnected(true);
      loadUnread();
    };

    const handleDisconnect = () => {
      setConnected(false);
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible") loadUnread();
    };

    chatSocket.on("connect", handleConnect);
    chatSocket.on("disconnect", handleDisconnect);
    chatSocket.on("connect_error", handleDisconnect);

    chatSocket.on("chat:message", scheduleUnread);
    chatSocket.on("chat:read", scheduleUnread);
    chatSocket.on("chat:conversation", scheduleUnread);

    document.addEventListener("visibilitychange", handleVisibility);

    setSocket(chatSocket);

    loadUnread();
    chatSocket.connect();

    // Dự phòng khi mất kết nối realtime.
    const interval = setInterval(() => {
      if (!chatSocket.connected && document.visibilityState === "visible") {
        loadUnread();
      }
    }, 15000);

    return () => {
      disposed = true;
      requestVersion += 1;
      refreshRef.current = null;

      clearTimeout(timer);
      clearInterval(interval);

      document.removeEventListener("visibilitychange", handleVisibility);

      destroy();
    };
  }, [userId, enabled]);

  const value = useMemo(() => ({
    socket,
    connected,
    unreadCount,
    refreshUnread,
  }), [socket, connected, unreadCount, refreshUnread]);

  return (
    <ChatContext.Provider value={value}>
      {children}
    </ChatContext.Provider>
  );
}