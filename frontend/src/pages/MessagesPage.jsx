import { useEffect, useRef, useState } from "react";
import { MessageCircle, MessagesSquare, Search, SquarePen, Send, X, ArrowLeft, RefreshCw, Check, CheckCheck, BookOpen, ChevronUp, Lock, Wifi, WifiOff } from "lucide-react";
import { chatApi } from "../api/services";
import { getErrorMessage } from "../api/client";
import { useAuth } from "../context/auth-context";
import { createChatSocket } from "../sockets/chatSocket";
import Alert from "../components/Alert";
import Pagination from "../components/Pagination";
import "./MessagesPage.css";

const PAGE_SIZE = 20;
const MESSAGE_LIMIT = 30;

const getId = (value) => String(value?._id || value?.id || (typeof value === "string" ? value : ""));

const formatTime = (value) => value ? new Date(value).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }) : "";

const formatDate = (value) => value ? new Date(value).toLocaleDateString("vi-VN") : "";

const conversationTime = (value) => {
  if (!value) return "";
  return formatDate(value) === formatDate(new Date()) ? formatTime(value) : formatDate(value);
};

const compareMessages = (a, b) =>
  new Date(a.createdAt) - new Date(b.createdAt) || getId(a).localeCompare(getId(b));

// Hợp nhất tin nhắn và chống trùng ID.
const mergeMessages = (...groups) => {
  const map = new Map();

  groups.flat().forEach((message) => {
    if (!message?._id) return;

    const id = getId(message);
    const previous = map.get(id);
    const receipts = new Map();

    [...(previous?.readBy || []), ...(message.readBy || [])].forEach((receipt) => {
      receipts.set(getId(receipt.user), receipt);
    });

    map.set(id, {
      ...previous,
      ...message,
      readBy: [...receipts.values()],
    });
  });

  return [...map.values()].sort(compareMessages);
};

const applyReadReceipt = (messages, event) => {
  const through = messages.find((message) => getId(message) === getId(event.throughMessageId));

  if (!through) return messages;

  return messages.map((message) => {
    if (
      compareMessages(message, through) > 0 ||
      getId(message.sender) === getId(event.userId) ||
      message.deletedAt ||
      message.readBy?.some((item) => getId(item.user) === getId(event.userId))
    ) return message;

    return {
      ...message,
      readBy: [...(message.readBy || []), { user: event.userId, readAt: event.readAt }],
    };
  });
};

// AVATAR
function Avatar({ user, large = false }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => { setFailed(false); }, [user?.avatarUrl]);

  return (
    <div className={`cgn-chat-avatar ${large ? "large" : ""}`}>
      {user?.avatarUrl && !failed ? (
        <img src={user.avatarUrl} alt="" onError={() => setFailed(true)} />
      ) : (
        <span>{(user?.fullName || "U").trim().charAt(0).toUpperCase() || "U"}</span>
      )}
    </div>
  );
}

// MESSAGE BUBBLE
function MessageBubble({ message, currentUserId }) {
  const mine = getId(message.sender) === currentUserId;
  const read = message.readBy?.some((item) => getId(item.user) && getId(item.user) !== currentUserId);

  return (
    <div className={`cgn-chat-message ${mine ? "mine" : "received"}`}>
      {!mine && <Avatar user={message.sender} />}

      <div className="cgn-chat-message-body">
        <div className={`cgn-chat-bubble ${message.deletedAt ? "deleted" : ""}`}>
          {message.deletedAt ? "Tin nhắn đã được thu hồi" : message.content}
        </div>

        <div className="cgn-chat-message-meta">
          <span>{formatTime(message.createdAt)}</span>

          {mine && !message.deletedAt && (
            <span className={read ? "read" : ""} title={read ? "Đã đọc" : "Đã gửi"}>
              {read ? <CheckCheck size={15} /> : <Check size={14} />}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

// MAIN COMPONENT
export default function MessagesPage() {
  const { user } = useAuth();
  const currentUserId = getId(user);
  const isInstructor = user?.role === "instructor";

  // SOCKET STATE
  const [connected, setConnected] = useState(false);
  const [pageVisible, setPageVisible] = useState(document.visibilityState === "visible");

  // CONVERSATION STATE
  const [conversations, setConversations] = useState([]);
  const [conversationPagination, setConversationPagination] = useState(null);
  const [conversationPage, setConversationPage] = useState(1);
  const [conversationSearch, setConversationSearch] = useState("");
  const [conversationKeyword, setConversationKeyword] = useState("");
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [unreadTotal, setUnreadTotal] = useState(0);

  // MESSAGE STATE
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const [messagePagination, setMessagePagination] = useState(null);
  const [messageLoading, setMessageLoading] = useState(false);
  const [olderLoading, setOlderLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [chatError, setChatError] = useState("");

  // COMPOSER STATE
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);

  // CONTACT STATE
  const [contactOpen, setContactOpen] = useState(false);
  const [contacts, setContacts] = useState([]);
  const [contactSearch, setContactSearch] = useState("");
  const [contactKeyword, setContactKeyword] = useState("");
  const [contactPage, setContactPage] = useState(1);
  const [contactPagination, setContactPagination] = useState(null);
  const [contactLoading, setContactLoading] = useState(false);
  const [contactError, setContactError] = useState("");
  const [creating, setCreating] = useState(false);

  // UI STATE
  const [mobileChat, setMobileChat] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  // REFS
  const socketRef = useRef(null);
  const messageListRef = useRef(null);
  const composerRef = useRef(null);
  const selectedIdRef = useRef(null);
  const openRequestRef = useRef(0);

  const sendLock = useRef(false);
  const createLock = useRef(false);
  const olderLock = useRef(false);
  const syncLock = useRef(false);
  const loadingLock = useRef(false);
  const readLock = useRef(false);

  const realtimeHandlersRef = useRef({});
  const realtimeBufferRef = useRef([]);
  const readBufferRef = useRef([]);
  const syncTimerRef = useRef(null);
  const listTimerRef = useRef(null);
  const syncSequenceRef = useRef(0);
  const pendingSyncRef = useRef(false);
  const messagesRef = useRef([]);

  const selectedId = getId(selected);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const scrollBottom = () => {
    requestAnimationFrame(() => {
      if (messageListRef.current) {
        messageListRef.current.scrollTop = messageListRef.current.scrollHeight;
      }
    });
  };

  const isNearBottom = () => {
    const container = messageListRef.current;

    if (!container) return true;

    return container.scrollHeight - container.scrollTop - container.clientHeight < 150;
  };

  const isChatVisible = () => {
    if (document.visibilityState !== "visible") return false;

    return window.innerWidth > 800 || mobileChat;
  };

  const refreshList = () => setReloadKey((value) => value + 1);

  // Debounce cập nhật danh sách.
  const scheduleListRefresh = () => {
    clearTimeout(listTimerRef.current);

    listTimerRef.current = setTimeout(() => {
      refreshList();
    }, 250);
  };

  // Debounce đồng bộ lịch sử.
  const scheduleMessageSync = () => {
    clearTimeout(syncTimerRef.current);

    syncTimerRef.current = setTimeout(() => {
      realtimeHandlersRef.current.sync?.();
    }, 250);
  };

  const runPendingSync = () => {
    if (pendingSyncRef.current) {
      pendingSyncRef.current = false;
      scheduleMessageSync();
    }
  };

  // LOAD CONVERSATIONS
  useEffect(() => {
    if (!currentUserId) return;

    let cancelled = false;

    async function loadConversations() {
      setListLoading(true);
      setListError("");

      try {
        const result = await chatApi.conversations({
          page: conversationPage,
          limit: PAGE_SIZE,
          keyword: conversationKeyword,
        });

        if (cancelled) return;

        const totalPages = Math.max(1, result.pagination?.totalPages || 1);

        if (conversationPage > totalPages) {
          setConversationPage(totalPages);
          return;
        }

        setConversations(result.data || []);
        setConversationPagination(result.pagination || null);
      } catch (error) {
        if (!cancelled) setListError(getErrorMessage(error));
      } finally {
        if (!cancelled) setListLoading(false);
      }
    }

    loadConversations();

    return () => { cancelled = true; };
  }, [currentUserId, conversationPage, conversationKeyword, reloadKey]);

  // LOAD UNREAD COUNT
  useEffect(() => {
    if (!currentUserId) return;

    let cancelled = false;

    chatApi.unreadCount()
      .then((result) => {
        if (!cancelled) setUnreadTotal(result.data?.unreadCount || 0);
      })
      .catch((error) => {
        console.error("Không thể tải số tin nhắn chưa đọc:", error);
      });

    return () => { cancelled = true; };
  }, [currentUserId, reloadKey]);

  // LOAD CONTACTS
  useEffect(() => {
    if (!contactOpen || !currentUserId) return;

    let cancelled = false;

    async function loadContacts() {
      setContactLoading(true);
      setContactError("");

      try {
        const result = await chatApi.contacts({
          page: contactPage,
          limit: PAGE_SIZE,
          keyword: contactKeyword,
        });

        if (cancelled) return;

        setContacts(result.data || []);
        setContactPagination(result.pagination || null);
      } catch (error) {
        if (!cancelled) setContactError(getErrorMessage(error));
      } finally {
        if (!cancelled) setContactLoading(false);
      }
    }

    loadContacts();

    return () => { cancelled = true; };
  }, [currentUserId, contactOpen, contactPage, contactKeyword]);

  // MARK AS READ
  const markRead = async (id, items) => {
    if (!id || selectedIdRef.current !== id || !isChatVisible() || readLock.current) return;

    const unread = items.filter((message) =>
      getId(message.sender) !== currentUserId &&
      !message.deletedAt &&
      !message.readBy?.some((item) => getId(item.user) === currentUserId)
    );

    const lastMessage = unread[unread.length - 1];

    if (!lastMessage) return;

    const request = openRequestRef.current;

    readLock.current = true;

    try {
      const result = await chatApi.markAsRead(id, lastMessage._id);

      if (selectedIdRef.current !== id || request !== openRequestRef.current) return;

      const receipt = {
        conversationId: id,
        userId: currentUserId,
        throughMessageId: lastMessage._id,
        readAt: result.data?.readAt || new Date().toISOString(),
      };

      setMessages((previous) => applyReadReceipt(previous, receipt));

      setConversations((previous) => previous.map((item) =>
        getId(item) === id ? { ...item, unreadCount: result.data?.unreadCount || 0 } : item
      ));

      scheduleListRefresh();
    } catch (error) {
      console.error("Không thể đánh dấu đã đọc:", error);
    } finally {
      if (request === openRequestRef.current) {
        readLock.current = false;
      }
    }
  };

  // Tự đánh dấu khi cuộc trò chuyện đang được hiển thị.
  useEffect(() => {
    if (!selectedId || messageLoading || !pageVisible || !isChatVisible()) return;

    const timer = setTimeout(() => {
      markRead(selectedId, messages);
    }, 350);

    return () => clearTimeout(timer);
  }, [selectedId, messages, messageLoading, mobileChat, pageVisible]);

  // OPEN CONVERSATION
  const openConversation = async (conversation) => {
    if (sendLock.current) return;

    const id = getId(conversation);

    if (!id) return;

    const request = ++openRequestRef.current;

    selectedIdRef.current = id;
    realtimeBufferRef.current = [];
    readBufferRef.current = [];
    pendingSyncRef.current = false;
    syncSequenceRef.current += 1;

    loadingLock.current = true;
    syncLock.current = false;
    olderLock.current = false;
    readLock.current = false;

    setSelected({ ...conversation, canSendMessage: false });
    setMessages([]);
    setMessagePagination(null);
    setDraft("");
    setChatError("");
    setMobileChat(true);
    setMessageLoading(true);
    setOlderLoading(false);
    setSyncing(false);

    try {
      const [detailResult, messagesResult] = await Promise.all([
        chatApi.getConversation(id),
        chatApi.messages(id, { page: 1, limit: MESSAGE_LIMIT }),
      ]);

      if (request !== openRequestRef.current) return;

      const items = mergeMessages(
        messagesResult.data || [],
        realtimeBufferRef.current
      );

      const merged = readBufferRef.current.reduce(applyReadReceipt, items);

      realtimeBufferRef.current = [];
      readBufferRef.current = [];

      setSelected(detailResult.data);
      setMessages(merged);
      setMessagePagination(messagesResult.pagination || null);

      scrollBottom();
    } catch (error) {
      if (request === openRequestRef.current) {
        setChatError(getErrorMessage(error));
      }
    } finally {
      if (request === openRequestRef.current) {
        loadingLock.current = false;
        setMessageLoading(false);
        runPendingSync();
      }
    }
  };

  // START CONVERSATION
  const startConversation = async (contact) => {
    if (createLock.current || sendLock.current) return;

    createLock.current = true;

    setCreating(true);
    setContactError("");

    try {
      const result = await chatApi.createConversation(contact._id);

      setContactOpen(false);
      setConversationPage(1);
      setConversationSearch("");
      setConversationKeyword("");

      refreshList();

      await openConversation(result.data);
    } catch (error) {
      setContactError(getErrorMessage(error));
    } finally {
      createLock.current = false;
      setCreating(false);
    }
  };

  // OPEN CONTACT DIALOG
  const openContacts = () => {
    setContactSearch("");
    setContactKeyword("");
    setContactPage(1);
    setContacts([]);
    setContactPagination(null);
    setContactError("");
    setContactOpen(true);
  };

  // LOAD OLDER MESSAGES - CURSOR PAGINATION
  const loadOlderMessages = async () => {
    if (
      !selectedId ||
      olderLock.current ||
      loadingLock.current ||
      syncLock.current ||
      sendLock.current
    ) return;

    if (!messagePagination?.hasMore || !messages.length) return;

    const id = selectedId;
    const request = openRequestRef.current;
    const before = messages[0]._id;

    const container = messageListRef.current;
    const previousHeight = container?.scrollHeight || 0;
    const previousTop = container?.scrollTop || 0;

    olderLock.current = true;

    setOlderLoading(true);
    setChatError("");

    try {
      const result = await chatApi.messages(id, {
        before,
        limit: MESSAGE_LIMIT,
      });

      if (request !== openRequestRef.current) return;

      setMessages((previous) => mergeMessages(result.data || [], previous));
      setMessagePagination(result.pagination || null);

      requestAnimationFrame(() => {
        if (messageListRef.current && selectedIdRef.current === id) {
          messageListRef.current.scrollTop =
            previousTop + messageListRef.current.scrollHeight - previousHeight;
        }
      });
    } catch (error) {
      if (request === openRequestRef.current) setChatError(getErrorMessage(error));
    } finally {
      if (request === openRequestRef.current) {
        olderLock.current = false;
        setOlderLoading(false);
        runPendingSync();
      }
    }
  };

  // SEND MESSAGE
  const sendMessage = async (event) => {
    event?.preventDefault();

    const content = draft.trim();

    if (
      !selectedId ||
      !content ||
      !selected?.canSendMessage ||
      sendLock.current ||
      loadingLock.current ||
      olderLock.current
    ) return;

    if (content.length > 5000) {
      setChatError("Tin nhắn không được vượt quá 5000 ký tự.");
      return;
    }

    const id = selectedId;
    const request = openRequestRef.current;

    sendLock.current = true;

    setSending(true);
    setChatError("");

    try {
      const result = await chatApi.sendMessage(id, content);
      const message = result.data;

      if (selectedIdRef.current === id && request === openRequestRef.current) {
        if (syncLock.current) {
          realtimeBufferRef.current = mergeMessages(realtimeBufferRef.current, [message]);
        }

        setMessages((previous) => mergeMessages(previous, [message]));
        setDraft("");

        scrollBottom();
      }

      setConversations((previous) => {
        const item = previous.find((conversation) => getId(conversation) === id);

        if (!item) return previous;

        if (item.lastMessageAt && new Date(item.lastMessageAt) > new Date(message.createdAt)) {
          return previous;
        }

        return [
          {
            ...item,
            lastMessageAt: message.createdAt,
            lastMessagePreview: content.slice(0, 300),
          },
          ...previous.filter((conversation) => getId(conversation) !== id),
        ];
      });

      scheduleListRefresh();
    } catch (error) {
      if (request === openRequestRef.current) {
        setChatError(getErrorMessage(error));

        if (error.response?.status === 403) {
          setSelected((previous) => getId(previous) === id
            ? { ...previous, canSendMessage: false }
            : previous
          );
        }
      }
    } finally {
      sendLock.current = false;
      setSending(false);
      runPendingSync();

      requestAnimationFrame(() => {
        composerRef.current?.focus();
      });
    }
  };

  // ENTER TO SEND
  const handleComposerKey = (event) => {
    if (event.nativeEvent.isComposing) return;

    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  };

  // SYNC CURRENT MESSAGES
  const syncCurrentMessages = async () => {
    const id = selectedIdRef.current;

    if (!id) return;

    if (
      loadingLock.current ||
      olderLock.current ||
      syncLock.current ||
      sendLock.current
    ) {
      pendingSyncRef.current = true;
      return;
    }

    const request = openRequestRef.current;
    const sequence = ++syncSequenceRef.current;
    const shouldScroll = isNearBottom();

    syncLock.current = true;
    realtimeBufferRef.current = [];
    readBufferRef.current = [];

    setSyncing(true);

    try {
      const [detail, result] = await Promise.all([
        chatApi.getConversation(id),
        chatApi.messages(id, { page: 1, limit: MESSAGE_LIMIT }),
      ]);

      if (
        selectedIdRef.current !== id ||
        request !== openRequestRef.current ||
        sequence !== syncSequenceRef.current
      ) return;

      const latest = mergeMessages(result.data || [], realtimeBufferRef.current);
      const receipts = [...readBufferRef.current];
      const previousMessages = messagesRef.current;

      const latestIds = new Set(latest.map(getId));
      const hasOverlap = previousMessages.some((message) => latestIds.has(getId(message)));

      // Nếu mất kết nối lâu và có khoảng trống lịch sử,
      // tải lại cửa sổ tin nhắn mới nhất để tránh bỏ sót.
      const preserveHistory = previousMessages.length > 0 && hasOverlap;

      setSelected(detail.data);

      setMessages((previous) => {
        const merged = preserveHistory
          ? mergeMessages(previous, latest)
          : mergeMessages(latest);

        return receipts.reduce(applyReadReceipt, merged);
      });

      if (!preserveHistory) {
        setMessagePagination(result.pagination || null);
      }

      realtimeBufferRef.current = [];
      readBufferRef.current = [];

      setChatError("");

      if (shouldScroll || !preserveHistory) scrollBottom();
    } catch (error) {
      if (request === openRequestRef.current) {
        setChatError(getErrorMessage(error));
      }
    } finally {
      if (request === openRequestRef.current && sequence === syncSequenceRef.current) {
        syncLock.current = false;
        setSyncing(false);
        runPendingSync();
      }
    }
  };

  // RECEIVE REALTIME MESSAGE
  const handleRealtimeMessage = ({ conversationId, message }) => {
    if (!message?._id) return;

    const id = getId(conversationId);

    scheduleListRefresh();

    if (selectedIdRef.current !== id) return;

    const shouldScroll = isNearBottom();

    if (loadingLock.current || syncLock.current) {
      realtimeBufferRef.current = mergeMessages(realtimeBufferRef.current, [message]);
    }

    setMessages((previous) => mergeMessages(previous, [message]));

    if (shouldScroll || getId(message.sender) === currentUserId) {
      scrollBottom();
    }
  };

  // RECEIVE READ RECEIPT
  const handleRealtimeRead = (event) => {
    scheduleListRefresh();

    if (selectedIdRef.current !== getId(event.conversationId)) return;

    if (loadingLock.current || syncLock.current) {
      readBufferRef.current.push(event);
    }

    const hasAnchor = messagesRef.current.some((message) =>
      getId(message) === getId(event.throughMessageId)
    );

    if (!hasAnchor && !loadingLock.current) {
      scheduleMessageSync();
    }

    setMessages((previous) => applyReadReceipt(previous, event));
  };

  // MANUAL REFRESH
  const refreshCurrentChat = () => {
    refreshList();
    syncCurrentMessages();
  };

  // UPDATE SOCKET HANDLERS
  useEffect(() => {
    realtimeHandlersRef.current = {
      sync: syncCurrentMessages,
      message: handleRealtimeMessage,
      read: handleRealtimeRead,
      conversation: scheduleListRefresh,
    };
  });

  // SOCKET CONNECTION
  useEffect(() => {
    if (!currentUserId) return;

    const { socket, destroy } = createChatSocket();

    socketRef.current = socket;

    socket.on("connect", () => {
      setConnected(true);
      refreshList();
      scheduleMessageSync();
    });

    socket.on("disconnect", () => {
      setConnected(false);
    });

    socket.on("connect_error", () => {
      setConnected(false);
    });

    socket.on("chat:message", (event) => {
      realtimeHandlersRef.current.message?.(event);
    });

    socket.on("chat:read", (event) => {
      realtimeHandlersRef.current.read?.(event);
    });

    socket.on("chat:conversation", () => {
      realtimeHandlersRef.current.conversation?.();
    });

    const onVisibilityChange = () => {
      const visible = document.visibilityState === "visible";

      setPageVisible(visible);

      if (visible) {
        refreshList();
        scheduleMessageSync();
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);

    socket.connect();

    return () => {
      clearTimeout(syncTimerRef.current);
      clearTimeout(listTimerRef.current);

      document.removeEventListener("visibilitychange", onVisibilityChange);

      openRequestRef.current += 1;
      syncSequenceRef.current += 1;

      selectedIdRef.current = null;
      socketRef.current = null;
      realtimeBufferRef.current = [];
      readBufferRef.current = [];

      destroy();
    };
  }, [currentUserId]);

  // FALLBACK POLLING
  // Nếu Socket mất kết nối, REST API vẫn có thể tải tin nhắn.
  useEffect(() => {
    if (!currentUserId || connected) return;

    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        refreshList();
        realtimeHandlersRef.current.sync?.();
      }
    }, 15000);

    return () => clearInterval(interval);
  }, [currentUserId, connected]);

  // SCROLL AFTER INITIAL LOAD
  useEffect(() => {
    if (!messageLoading && selectedId) scrollBottom();
  }, [selectedId, messageLoading]);

  // CLOSE CONTACT DIALOG
  useEffect(() => {
    if (!contactOpen) return;

    const handleKey = (event) => {
      if (event.key === "Escape" && !createLock.current) {
        setContactOpen(false);
      }
    };

    window.addEventListener("keydown", handleKey);

    return () => window.removeEventListener("keydown", handleKey);
  }, [contactOpen]);

  return (
    <div className="cgn-chat-page">

      {/* PAGE HEADER */}
      <header className="cgn-chat-page-header">
        <div>
          <span className="cgn-chat-eyebrow">
            <MessagesSquare size={15} />
            {isInstructor ? "KHÔNG GIAN GIẢNG DẠY" : "KHÔNG GIAN HỌC TẬP"}
          </span>

          <h1>Tin nhắn</h1>

          <p>
            {isInstructor
              ? "Trao đổi và hỗ trợ học viên trong quá trình học tập."
              : "Trao đổi với giảng viên và giải đáp thắc mắc về khóa học."}
          </p>
        </div>

        <div className="cgn-chat-header-right">
          <span className={`cgn-chat-connection ${connected ? "connected" : "disconnected"}`}>
            {connected ? <Wifi size={15} /> : <WifiOff size={15} />}
            {connected ? "Đã kết nối" : "Mất kết nối realtime"}
          </span>

          <div className="cgn-chat-page-icon">
            <MessageCircle size={33} strokeWidth={1.7} />
          </div>
        </div>
      </header>

      <div className={`cgn-chat-workspace ${mobileChat ? "mobile-chat-open" : ""}`}>

        {/* CONVERSATION SIDEBAR */}
        <aside className="cgn-chat-sidebar">
          <div className="cgn-chat-sidebar-header">
            <div>
              <h2>
                Trò chuyện
                {unreadTotal > 0 && (
                  <span className="cgn-chat-unread-total">
                    {unreadTotal > 99 ? "99+" : unreadTotal}
                  </span>
                )}
              </h2>

              <small>Danh sách cuộc trò chuyện</small>
            </div>

            <button type="button" className="cgn-chat-icon-btn primary" title="Cuộc trò chuyện mới" aria-label="Cuộc trò chuyện mới" onClick={openContacts} disabled={sending}>
              <SquarePen size={19} />
            </button>
          </div>

          {/* SEARCH CONVERSATION */}
          <form className="cgn-chat-search" onSubmit={(event) => {
            event.preventDefault();
            setConversationPage(1);
            setConversationKeyword(conversationSearch.trim());
          }}>
            <Search size={17} />

            <input
              placeholder="Tìm cuộc trò chuyện..."
              value={conversationSearch}
              onChange={(event) => setConversationSearch(event.target.value)}
              maxLength={120}
              aria-label="Tìm cuộc trò chuyện"
            />

            {conversationSearch && (
              <button type="button" aria-label="Xóa tìm kiếm" onClick={() => {
                setConversationSearch("");
                setConversationKeyword("");
                setConversationPage(1);
              }}>
                <X size={14} />
              </button>
            )}
          </form>

          {/* CONVERSATION LIST */}
          <div className="cgn-chat-list">
            <Alert>{listError}</Alert>

            {listLoading && conversations.length === 0 ? (
              <div className="cgn-chat-small-empty">
                <RefreshCw size={25} className="cgn-chat-spin" />
                <span>Đang tải...</span>
              </div>
            ) : conversations.length === 0 ? (
              <div className="cgn-chat-small-empty">
                <MessageCircle size={30} />
                <strong>Chưa có cuộc trò chuyện</strong>

                <span>
                  {conversationKeyword
                    ? "Không tìm thấy kết quả phù hợp."
                    : "Bắt đầu nhắn tin với người liên hệ."}
                </span>

                <button type="button" className="cgn-chat-btn" onClick={openContacts}>
                  Nhắn tin mới
                </button>
              </div>
            ) : (
              conversations.map((item) => (
                <button key={item._id} type="button" className={`cgn-chat-conversation ${selectedId === getId(item) ? "active" : ""}`} disabled={sending} onClick={() => {
                  if (selectedId === getId(item)) {
                    setMobileChat(true);
                    refreshCurrentChat();
                  } else {
                    openConversation(item);
                  }
                }}>
                  <Avatar user={item.otherUser} />

                  <div className="cgn-chat-conversation-info">
                    <div className="cgn-chat-conversation-top">
                      <strong>{item.otherUser?.fullName || "Người dùng"}</strong>
                      <time>{conversationTime(item.lastMessageAt || item.createdAt)}</time>
                    </div>

                    <div className="cgn-chat-conversation-bottom">
                      <span className={item.unreadCount > 0 ? "unread-preview" : ""}>
                        {item.lastMessagePreview || "Bắt đầu cuộc trò chuyện"}
                      </span>

                      {item.unreadCount > 0 && (
                        <b className="cgn-chat-unread">
                          {item.unreadCount > 99 ? "99+" : item.unreadCount}
                        </b>
                      )}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>

          {/* CONVERSATION FOOTER */}
          <div className="cgn-chat-sidebar-footer">
            <Pagination pagination={conversationPagination} onChange={setConversationPage} />

            <button type="button" className="cgn-chat-refresh-link" onClick={refreshList}>
              <RefreshCw size={14} className={listLoading ? "cgn-chat-spin" : ""} />
              Làm mới danh sách
            </button>
          </div>
        </aside>

        {/* MAIN CHAT */}
        <section className="cgn-chat-main">
          {!selected ? (
            <div className="cgn-chat-welcome">
              <div className="cgn-chat-welcome-icon">
                <MessagesSquare size={52} strokeWidth={1.4} />
              </div>

              <h2>Chào mừng đến với Tin nhắn</h2>

              <p>
                Chọn một cuộc trò chuyện hoặc bắt đầu trao đổi với
                {isInstructor ? " học viên" : " giảng viên"} của bạn.
              </p>

              <button type="button" className="cgn-chat-btn" onClick={openContacts}>
                <SquarePen size={17} />
                Bắt đầu trò chuyện
              </button>
            </div>
          ) : (
            <>
              {/* CHAT HEADER */}
              <header className="cgn-chat-main-header">
                <button type="button" className="cgn-chat-icon-btn cgn-chat-mobile-back" aria-label="Quay lại" onClick={() => setMobileChat(false)}>
                  <ArrowLeft size={21} />
                </button>

                <Avatar user={selected.otherUser} large />

                <div className="cgn-chat-person">
                  <h3>{selected.otherUser?.fullName || "Người dùng"}</h3>
                  <span>{isInstructor ? "Học viên" : "Giảng viên"}</span>
                </div>

                <button
                  type="button"
                  className="cgn-chat-icon-btn"
                  title="Cập nhật tin nhắn"
                  aria-label="Cập nhật tin nhắn"
                  disabled={sending || messageLoading || syncing || olderLoading}
                  onClick={refreshCurrentChat}
                >
                  <RefreshCw size={18} className={messageLoading || syncing ? "cgn-chat-spin" : ""} />
                </button>
              </header>

              {/* CHAT ERROR */}
              {chatError && (
                <div className="cgn-chat-error">
                  <Alert>{chatError}</Alert>
                </div>
              )}

              {/* MESSAGE HISTORY */}
              <div ref={messageListRef} className="cgn-chat-messages" aria-live="polite">
                {messageLoading ? (
                  <div className="cgn-chat-small-empty">
                    <RefreshCw size={28} className="cgn-chat-spin" />
                    <span>Đang tải tin nhắn...</span>
                  </div>
                ) : (
                  <>
                    {messagePagination?.hasMore && (
                      <button
                        type="button"
                        className="cgn-chat-load-older"
                        disabled={olderLoading || sending || syncing}
                        onClick={loadOlderMessages}
                      >
                        {olderLoading
                          ? <RefreshCw size={14} className="cgn-chat-spin" />
                          : <ChevronUp size={15} />}

                        {olderLoading ? "Đang tải..." : "Tải tin nhắn cũ"}
                      </button>
                    )}

                    {messages.length === 0 ? (
                      <div className="cgn-chat-small-empty conversation-empty">
                        <MessageCircle size={35} />

                        <strong>
                          {chatError ? "Không thể tải cuộc trò chuyện" : "Bắt đầu cuộc trò chuyện"}
                        </strong>

                        <span>
                          {chatError ? "Vui lòng thử cập nhật lại." : "Hãy gửi lời chào đầu tiên."}
                        </span>

                        {chatError && (
                          <button type="button" className="cgn-chat-btn" onClick={refreshCurrentChat}>
                            Thử lại
                          </button>
                        )}
                      </div>
                    ) : (
                      messages.map((message, index) => {
                        const day = formatDate(message.createdAt);
                        const showDate = index === 0 || day !== formatDate(messages[index - 1].createdAt);

                        return (
                          <div key={message._id} className="cgn-chat-message-group">
                            {showDate && (
                              <div className="cgn-chat-date-divider">
                                <span>{day === formatDate(new Date()) ? "Hôm nay" : day}</span>
                              </div>
                            )}

                            <MessageBubble message={message} currentUserId={currentUserId} />
                          </div>
                        );
                      })
                    )}
                  </>
                )}
              </div>

              {/* MESSAGE COMPOSER */}
              {!messageLoading && !selected.canSendMessage ? (
                <div className="cgn-chat-locked">
                  <Lock size={17} />
                  <span>Cuộc trò chuyện hiện không cho phép gửi tin nhắn mới.</span>
                </div>
              ) : (
                <form className="cgn-chat-composer" onSubmit={sendMessage}>
                  <div className="cgn-chat-composer-input">
                    <textarea
                      ref={composerRef}
                      rows={2}
                      value={draft}
                      maxLength={5000}
                      disabled={sending || messageLoading}
                      onChange={(event) => setDraft(event.target.value)}
                      onKeyDown={handleComposerKey}
                      placeholder="Nhập tin nhắn..."
                      aria-label="Nội dung tin nhắn"
                    />

                    <div className="cgn-chat-composer-hint">
                      <span>Enter để gửi · Shift + Enter để xuống dòng</span>
                      <span>{draft.length}/5000</span>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="cgn-chat-send"
                    title="Gửi tin nhắn"
                    aria-label="Gửi tin nhắn"
                    disabled={!draft.trim() || sending || messageLoading || olderLoading || !selected.canSendMessage}
                  >
                    {sending
                      ? <RefreshCw size={21} className="cgn-chat-spin" />
                      : <Send size={21} />}
                  </button>
                </form>
              )}
            </>
          )}
        </section>
      </div>

      {/* NEW CONVERSATION DIALOG */}
      {contactOpen && (
        <div className="cgn-chat-overlay" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !creating) {
            setContactOpen(false);
          }
        }}>
          <section className="cgn-chat-dialog" role="dialog" aria-modal="true" aria-labelledby="chat-dialog-title">
            <header className="cgn-chat-dialog-header">
              <div>
                <h2 id="chat-dialog-title">Cuộc trò chuyện mới</h2>
                <p>Chọn {isInstructor ? "học viên" : "giảng viên"} bạn muốn trao đổi.</p>
              </div>

              <button type="button" className="cgn-chat-icon-btn" aria-label="Đóng" disabled={creating} onClick={() => setContactOpen(false)}>
                <X size={21} />
              </button>
            </header>

            {/* CONTACT SEARCH */}
            <form className="cgn-chat-search contact-search" onSubmit={(event) => {
              event.preventDefault();
              setContactPage(1);
              setContactKeyword(contactSearch.trim());
            }}>
              <Search size={17} />

              <input
                autoFocus
                placeholder="Tìm theo tên hoặc khóa học..."
                value={contactSearch}
                maxLength={120}
                onChange={(event) => setContactSearch(event.target.value)}
                aria-label="Tìm người liên hệ"
              />

              {contactSearch && (
                <button type="button" aria-label="Xóa từ khóa" onClick={() => {
                  setContactSearch("");
                  setContactKeyword("");
                  setContactPage(1);
                }}>
                  <X size={15} />
                </button>
              )}
            </form>

            <Alert>{contactError}</Alert>

            {/* CONTACT LIST */}
            <div className="cgn-chat-contact-list">
              {contactLoading ? (
                <div className="cgn-chat-small-empty">
                  <RefreshCw size={27} className="cgn-chat-spin" />
                  <span>Đang tải danh sách...</span>
                </div>
              ) : contacts.length === 0 ? (
                <div className="cgn-chat-small-empty">
                  <BookOpen size={30} />

                  <strong>Không có người liên hệ phù hợp</strong>

                  <span>
                    {contactKeyword
                      ? "Hãy thử từ khóa khác."
                      : isInstructor
                        ? "Chưa có học viên đăng ký khóa học của bạn."
                        : "Bạn cần đăng ký khóa học để nhắn tin với giảng viên."}
                  </span>
                </div>
              ) : (
                contacts.map((contact) => (
                  <button key={contact._id} type="button" className="cgn-chat-contact" disabled={creating} onClick={() => startConversation(contact)}>
                    <Avatar user={contact} />

                    <div className="cgn-chat-contact-info">
                      <strong>{contact.fullName}</strong>
                      <span>{contact.courses?.map((course) => course.title).join(" · ") || "Khóa học"}</span>
                    </div>

                    {creating
                      ? <RefreshCw size={18} className="cgn-chat-spin" />
                      : <MessageCircle size={19} />}
                  </button>
                ))
              )}
            </div>

            <footer className="cgn-chat-dialog-footer">
              <Pagination pagination={contactPagination} onChange={setContactPage} />

              <button type="button" className="cgn-chat-btn secondary" disabled={creating} onClick={() => setContactOpen(false)}>
                Đóng
              </button>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}