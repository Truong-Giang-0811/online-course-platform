import { useEffect, useRef, useState } from "react";
import { MessageCircle, MessagesSquare, Search, SquarePen, Send, X, ArrowLeft, RefreshCw, Check, CheckCheck, BookOpen, ChevronUp, Lock, Wifi, WifiOff, Paperclip, ImagePlus, FileText, Download, FileSpreadsheet, Presentation, File, MoreHorizontal, Undo2, AlertTriangle } from "lucide-react";
import { chatApi } from "../api/services";
import { getErrorMessage } from "../api/client";
import { useAuth } from "../context/auth-context";
import { useChat } from "../context/chat-context";
import Alert from "../components/Alert";
import Pagination from "../components/Pagination";
import "./MessagesPage.css";

const PAGE_SIZE = 20;
const MESSAGE_LIMIT = 30;

const MAX_CHAT_FILES = 5;
const MAX_CHAT_FILE_SIZE = 10 * 1024 * 1024;
const MAX_CHAT_TOTAL_SIZE = 20 * 1024 * 1024;

const CHAT_IMAGE_TYPES = [".jpg", ".jpeg", ".png", ".webp"];
const CHAT_DOCUMENT_TYPES = [".pdf", ".doc", ".docx", ".ppt", ".pptx", ".xls", ".xlsx"];
const CHAT_ACCEPT = [...CHAT_IMAGE_TYPES, ...CHAT_DOCUMENT_TYPES].join(",");

const getFileExtension = (name = "") => {
  const index = name.lastIndexOf(".");
  return index >= 0 ? name.slice(index).toLowerCase() : "";
};

const isImageFile = (file) => CHAT_IMAGE_TYPES.includes(getFileExtension(file.name));

const formatFileSize = (bytes = 0) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const getFileIcon = (name) => {
  const extension = getFileExtension(name);

  if (CHAT_IMAGE_TYPES.includes(extension)) return ImagePlus;
  if ([".xls", ".xlsx"].includes(extension)) return FileSpreadsheet;
  if ([".ppt", ".pptx"].includes(extension)) return Presentation;
  if ([".doc", ".docx", ".pdf"].includes(extension)) return FileText;

  return File;
};

const getAttachmentPreview = (content, attachments = []) => {
  if (content) return content.slice(0, 300);
  if (!attachments.length) return "";

  if (attachments.every((item) => item.type === "image")) {
    return `[Hình ảnh] ${attachments.length} ảnh`;
  }

  if (attachments.length === 1) {
    return `[Tệp đính kèm] ${attachments[0].name}`.slice(0, 300);
  }

  return `[Tệp đính kèm] ${attachments.length} file`;
};

const getId = (value) => String(value?._id || value?.id || (typeof value === "string" ? value : ""));

const formatTime = (value) => value ? new Date(value).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }) : "";

const formatDate = (value) => value ? new Date(value).toLocaleDateString("vi-VN") : "";

const conversationTime = (value) => {
  if (!value) return "";
  return formatDate(value) === formatDate(new Date()) ? formatTime(value) : formatDate(value);
};

const compareMessages = (a, b) => new Date(a.createdAt) - new Date(b.createdAt) || getId(a).localeCompare(getId(b));

// Hợp nhất tin nhắn, chống trùng ID và khôi phục nhầm tin đã thu hồi.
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

    const merged = {
      ...previous,
      ...message,
      readBy: [...receipts.values()],
    };

    // Tin nhắn đã thu hồi không được phục hồi bởi dữ liệu cũ.
    if (previous?.deletedAt || message.deletedAt) {
      merged.deletedAt = previous?.deletedAt || message.deletedAt;
      merged.content = "";
      merged.attachments = [];
    }

    map.set(id, merged);
  });

  return [...map.values()].sort(compareMessages);
};

// Cập nhật trạng thái đã đọc.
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

// ============================================================
// AVATAR
// ============================================================

function Avatar({ user, large = false, online = false, showStatus = false }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => { setFailed(false); }, [user?.avatarUrl]);

  return (
    <div className="cgn-chat-avatar-wrapper">
      <div className={`cgn-chat-avatar ${large ? "large" : ""}`}>
        {user?.avatarUrl && !failed ? (
          <img src={user.avatarUrl} alt="" onError={() => setFailed(true)} />
        ) : (
          <span>{(user?.fullName || "U").trim().charAt(0).toUpperCase() || "U"}</span>
        )}
      </div>

      {showStatus && (
        <span className={`cgn-chat-status-dot ${online ? "online" : "offline"}`} title={online ? "Đang hoạt động" : "Không hoạt động"} />
      )}
    </div>
  );
}

// ============================================================
// FILE ATTACHMENTS
// ============================================================

function AttachmentItem({ attachment, conversationId, messageId }) {
  const [imageUrl, setImageUrl] = useState("");
  const [imageLoading, setImageLoading] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");

  const downloadControllerRef = useRef(null);

  const isImage = attachment.type === "image";
  const FileIcon = getFileIcon(attachment.name);

  // Tải ảnh thông qua API có xác thực.
  useEffect(() => {
    if (!isImage || !attachment._id || !conversationId || !messageId) return;

    const controller = new AbortController();

    let disposed = false;
    let objectUrl = null;

    setImageLoading(true);
    setImageError(false);
    setImageUrl("");

    const loadImage = async () => {
      try {
        const blob = await chatApi.getAttachment(conversationId, messageId, attachment._id, controller.signal);

        if (disposed) return;

        if (!(blob instanceof Blob)) {
          throw new Error("Dữ liệu ảnh không hợp lệ.");
        }

        objectUrl = URL.createObjectURL(blob);

        setImageUrl(objectUrl);
      } catch {
        if (!disposed && !controller.signal.aborted) {
          setImageError(true);
        }
      } finally {
        if (!disposed) setImageLoading(false);
      }
    };

    loadImage();

    return () => {
      disposed = true;
      controller.abort();

      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [isImage, conversationId, messageId, attachment._id]);

  useEffect(() => {
    return () => downloadControllerRef.current?.abort();
  }, []);

  // Tải tài liệu hoặc ảnh về máy.
  const handleDownload = async () => {
    if (downloadControllerRef.current || !attachment._id) return;

    const controller = new AbortController();

    downloadControllerRef.current = controller;

    setDownloading(true);
    setDownloadError("");

    try {
      const blob = await chatApi.downloadAttachment(conversationId, messageId, attachment._id, controller.signal);

      if (controller.signal.aborted) return;

      if (!(blob instanceof Blob)) {
        throw new Error("Dữ liệu file không hợp lệ.");
      }

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = attachment.name || "attachment";

      document.body.appendChild(link);
      link.click();
      link.remove();

      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      if (!controller.signal.aborted) {
        setDownloadError("Không thể tải file. Vui lòng thử lại.");
      }
    } finally {
      downloadControllerRef.current = null;

      if (!controller.signal.aborted) setDownloading(false);
    }
  };

  const openImage = () => {
    if (!imageUrl) return;

    window.open(imageUrl, "_blank", "noopener,noreferrer");
  };

  if (isImage) {
    return (
      <div className="cgn-chat-image-attachment">
        {imageLoading ? (
          <div className="cgn-chat-image-placeholder">
            <RefreshCw size={23} className="cgn-chat-spin" />
            <span>Đang tải ảnh...</span>
          </div>
        ) : imageError || !imageUrl ? (
          <div className="cgn-chat-image-placeholder">
            <ImagePlus size={25} />
            <span>Không thể tải ảnh</span>
          </div>
        ) : (
          <button type="button" className="cgn-chat-image-open" onClick={openImage} title="Xem ảnh kích thước đầy đủ">
            <img src={imageUrl} alt={attachment.name} onError={() => setImageError(true)} />
          </button>
        )}

        <div className="cgn-chat-image-footer">
          <span title={attachment.name}>{attachment.name}</span>

          <button type="button" className="cgn-chat-attachment-download" onClick={handleDownload} disabled={downloading} title="Tải ảnh xuống" aria-label="Tải ảnh xuống">
            {downloading ? <RefreshCw size={16} className="cgn-chat-spin" /> : <Download size={16} />}
          </button>
        </div>

        {downloadError && <small className="cgn-chat-file-error">{downloadError}</small>}
      </div>
    );
  }

  return (
    <div className="cgn-chat-file-attachment">
      <div className={`cgn-chat-file-icon file-${getFileExtension(attachment.name).slice(1)}`}>
        <FileIcon size={24} strokeWidth={1.8} />
      </div>

      <div className="cgn-chat-file-info">
        <strong title={attachment.name}>{attachment.name || "Tài liệu đính kèm"}</strong>

        <small>
          {getFileExtension(attachment.name).slice(1).toUpperCase() || "FILE"} · {formatFileSize(attachment.sizeBytes)}
        </small>

        {downloadError && <small className="cgn-chat-file-error">{downloadError}</small>}
      </div>

      <button type="button" className="cgn-chat-attachment-download" onClick={handleDownload} disabled={downloading} title="Tải tài liệu xuống" aria-label="Tải tài liệu xuống">
        {downloading ? <RefreshCw size={19} className="cgn-chat-spin" /> : <Download size={19} />}
      </button>
    </div>
  );
}

// ============================================================
// SELECTED FILE PREVIEW
// ============================================================

function SelectedFilePreview({ item, onRemove, disabled }) {
  const [previewUrl, setPreviewUrl] = useState("");
  const FileIcon = getFileIcon(item.file.name);

  useEffect(() => {
    if (!isImageFile(item.file)) return;

    const url = URL.createObjectURL(item.file);

    setPreviewUrl(url);

    return () => URL.revokeObjectURL(url);
  }, [item.file]);

  return (
    <div className="cgn-chat-selected-file">
      {previewUrl ? (
        <img className="cgn-chat-selected-thumbnail" src={previewUrl} alt={item.file.name} />
      ) : (
        <div className="cgn-chat-selected-file-icon">
          <FileIcon size={23} />
        </div>
      )}

      <div className="cgn-chat-selected-file-info">
        <strong title={item.file.name}>{item.file.name}</strong>
        <small>{formatFileSize(item.file.size)}</small>
      </div>

      <button type="button" className="cgn-chat-remove-file" onClick={() => onRemove(item.id)} disabled={disabled} title="Xóa file đính kèm" aria-label={`Xóa ${item.file.name}`}>
        <X size={15} />
      </button>
    </div>
  );
} 

// ============================================================
// MESSAGE BUBBLE
// ============================================================

function MessageBubble({ message, currentUserId, conversationId, onRecall, recalling }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  const mine = getId(message.sender) === currentUserId;
  const read = message.readBy?.some((item) => getId(item.user) && getId(item.user) !== currentUserId);
  const attachments = message.deletedAt ? [] : message.attachments || [];

  // Đóng menu khi nhấn ra ngoài.
  useEffect(() => {
    if (!menuOpen) return;

    const handleOutside = (event) => {
      if (!menuRef.current?.contains(event.target)) {
        setMenuOpen(false);
      }
    };

    const handleKey = (event) => {
      if (event.key === "Escape") setMenuOpen(false);
    };

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);

    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (message.deletedAt) setMenuOpen(false);
  }, [message.deletedAt]);

  return (
    <div className={`cgn-chat-message ${mine ? "mine" : "received"}`}>
      {!mine && <Avatar user={message.sender} />}

      <div className="cgn-chat-message-body">
        <div className="cgn-chat-bubble-row">

          {/* MESSAGE ACTIONS */}
          {mine && !message.deletedAt && (
            <div className={`cgn-chat-message-actions ${menuOpen ? "active" : ""}`} ref={menuRef}>
              <button
                type="button"
                className="cgn-chat-message-more"
                title="Tùy chọn tin nhắn"
                aria-label="Tùy chọn tin nhắn"
                aria-expanded={menuOpen}
                disabled={recalling}
                onClick={() => setMenuOpen((previous) => !previous)}
              >
                <MoreHorizontal size={19} />
              </button>

              {menuOpen && (
                <div className="cgn-chat-message-menu">
                  <button type="button" onClick={() => {
                    setMenuOpen(false);
                    onRecall?.(message);
                  }}>
                    <Undo2 size={16} />
                    <span>Thu hồi tin nhắn</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* MESSAGE CONTENT */}
          <div className={`cgn-chat-bubble ${message.deletedAt ? "deleted" : ""} ${attachments.length ? "has-attachments" : ""}`}>
            {message.deletedAt ? (
              <span className="cgn-chat-recalled-text">Tin nhắn đã được thu hồi</span>
            ) : (
              <>
                {message.content && (
                  <div className="cgn-chat-bubble-text">{message.content}</div>
                )}

                {attachments.length > 0 && (
                  <div className="cgn-chat-attachments">
                    {attachments.map((attachment, index) => (
                      <AttachmentItem
                        key={attachment._id || index}
                        attachment={attachment}
                        conversationId={conversationId || getId(message.conversation)}
                        messageId={getId(message)}
                      />
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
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

// ============================================================
// MAIN COMPONENT
// ============================================================

export default function MessagesPage() {
  const { user } = useAuth();
  const { socket, connected, unreadCount: unreadTotal, refreshUnread } = useChat();

  const currentUserId = getId(user);
  const isInstructor = user?.role === "instructor";

  // SOCKET STATE
  const [pageVisible, setPageVisible] = useState(document.visibilityState === "visible");
  const [onlineUsers, setOnlineUsers] = useState({});
  const [typingUsers, setTypingUsers] = useState({});

  // CONVERSATION STATE
  const [conversations, setConversations] = useState([]);
  const [conversationPagination, setConversationPagination] = useState(null);
  const [conversationPage, setConversationPage] = useState(1);
  const [conversationSearch, setConversationSearch] = useState("");
  const [conversationKeyword, setConversationKeyword] = useState("");
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");

  // MESSAGE STATE
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const [messagePagination, setMessagePagination] = useState(null);
  const [messageLoading, setMessageLoading] = useState(false);
  const [olderLoading, setOlderLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [chatError, setChatError] = useState("");
  const [recallTarget, setRecallTarget] = useState(null);
  const [recalling, setRecalling] = useState(false);
  const [recallError, setRecallError] = useState("");

  // COMPOSER STATE
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [uploadProgress, setUploadProgress] = useState(0);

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

  const fileInputRef = useRef(null);
  const imageInputRef = useRef(null);
  const nextFileIdRef = useRef(0);
  const recallLock = useRef(false);

  // TYPING REFS
  const typingTimerRef = useRef(null);
  const typingSentRef = useRef(0);
  const typingConversationRef = useRef(null);
  const incomingTypingTimersRef = useRef(new Map());

  const selectedId = getId(selected);
  const selectedOnline = connected && onlineUsers[selectedId] === true;
  const presenceKnown = connected && Object.prototype.hasOwnProperty.call(onlineUsers, selectedId);

  const selectedTyping = connected && Object.values(typingUsers).some((item) =>
    item.conversationId === selectedId && item.userId === getId(selected?.otherUser)
  );

  const isConversationTyping = (id) => connected && Object.values(typingUsers).some((item) => item.conversationId === id);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // ==========================================================
  // SCROLL HELPERS
  // ==========================================================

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

  // ==========================================================
  // REFRESH HELPERS
  // ==========================================================

  const refreshList = () => setReloadKey((value) => value + 1);

  const scheduleListRefresh = () => {
    clearTimeout(listTimerRef.current);
    listTimerRef.current = setTimeout(refreshList, 250);
  };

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

  // ==========================================================
  // LOAD CONVERSATIONS
  // ==========================================================

  useEffect(() => {
    if (!currentUserId) return;

    let cancelled = false;

    async function loadConversations() {
      setListLoading(true);
      setListError("");

      try {
        const result = await chatApi.conversations({ page: conversationPage, limit: PAGE_SIZE, keyword: conversationKeyword });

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
    if (currentUserId) refreshUnread();
  }, [currentUserId, reloadKey, refreshUnread]);

  // ==========================================================
  // LOAD CONTACTS
  // ==========================================================

  useEffect(() => {
    if (!contactOpen || !currentUserId) return;

    let cancelled = false;

    async function loadContacts() {
      setContactLoading(true);
      setContactError("");

      try {
        const result = await chatApi.contacts({ page: contactPage, limit: PAGE_SIZE, keyword: contactKeyword });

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

  // ==========================================================
  // ONLINE / OFFLINE
  // ==========================================================

  useEffect(() => {
    if (!socket || !connected) return;

    const conversationIds = [...new Set([...conversations.map(getId), selectedId].filter(Boolean))];

    if (!conversationIds.length) return;

    const requestPresence = () => {
      if (socket.connected) {
        socket.emit("chat:presence:get", { conversationIds });
      }
    };

    const timer = setTimeout(requestPresence, 350);
    const interval = setInterval(requestPresence, 30000);

    return () => {
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, [socket, connected, conversations, selectedId]);

  // ==========================================================
  // TYPING HELPERS
  // ==========================================================

  const stopTyping = () => {
    clearTimeout(typingTimerRef.current);
    typingTimerRef.current = null;

    const conversationId = typingConversationRef.current;

    if (socket?.connected && conversationId) {
      socket.emit("chat:typing", { conversationId, typing: false });
    }

    typingConversationRef.current = null;
    typingSentRef.current = 0;
  };

  const handleDraftChange = (event) => {
    const value = event.target.value;

    setDraft(value);

    if (!value.trim() || !socket?.connected || !selectedId || !selected?.canSendMessage) {
      stopTyping();
      return;
    }

    const now = Date.now();

    typingConversationRef.current = selectedId;

    // Không phát sự kiện liên tục mỗi khi nhấn một phím.
    if (now - typingSentRef.current >= 1000) {
      socket.emit("chat:typing", { conversationId: selectedId, typing: true });
      typingSentRef.current = now;
    }

    clearTimeout(typingTimerRef.current);

    typingTimerRef.current = setTimeout(stopTyping, 3000);
  };

  // ==========================================================
  // RECEIVE PRESENCE & TYPING
  // ==========================================================

  useEffect(() => {
    if (!socket) return;

    const clearConversationTyping = (conversationId) => {
      for (const [key, timer] of incomingTypingTimersRef.current.entries()) {
        if (key.startsWith(`${conversationId}:`)) {
          clearTimeout(timer);
          incomingTypingTimersRef.current.delete(key);
        }
      }

      setTypingUsers((previous) => Object.fromEntries(
        Object.entries(previous).filter(([, item]) => item.conversationId !== conversationId)
      ));
    };

    const handlePresence = (event) => {
      if (!event?.conversationId) return;

      const conversationId = String(event.conversationId);

      setOnlineUsers((previous) => ({
        ...previous,
        [conversationId]: Boolean(event.online),
      }));

      if (!event.online) clearConversationTyping(conversationId);
    };

    const handlePresenceList = (items) => {
      if (!Array.isArray(items)) return;

      setOnlineUsers((previous) => {
        const next = { ...previous };

        items.forEach((item) => {
          if (item?.conversationId) {
            next[String(item.conversationId)] = Boolean(item.online);
          }
        });

        return next;
      });

      items.forEach((item) => {
        if (item?.conversationId && !item.online) {
          clearConversationTyping(String(item.conversationId));
        }
      });
    };

    const handleTyping = (event) => {
      if (!event?.conversationId || !event?.userId) return;
      if (String(event.userId) === currentUserId) return;

      const conversationId = String(event.conversationId);
      const userId = String(event.userId);
      const key = `${conversationId}:${userId}:${event.sourceId || ""}`;

      clearTimeout(incomingTypingTimersRef.current.get(key));
      incomingTypingTimersRef.current.delete(key);

      const removeTyping = () => {
        setTypingUsers((previous) => {
          if (!previous[key]) return previous;

          const next = { ...previous };
          delete next[key];

          return next;
        });
      };

      if (event.typing) {
        setTypingUsers((previous) => ({
          ...previous,
          [key]: { ...event, conversationId, userId },
        }));

        const timer = setTimeout(() => {
          removeTyping();
          incomingTypingTimersRef.current.delete(key);
        }, 4000);

        incomingTypingTimersRef.current.set(key, timer);
      } else {
        removeTyping();
      }
    };

    const handleDisconnect = () => {
      setOnlineUsers({});
      setTypingUsers({});

      clearTimeout(typingTimerRef.current);
      typingConversationRef.current = null;
      typingSentRef.current = 0;

      incomingTypingTimersRef.current.forEach((timer) => clearTimeout(timer));
      incomingTypingTimersRef.current.clear();
    };

    socket.on("chat:presence", handlePresence);
    socket.on("chat:presence:list", handlePresenceList);
    socket.on("chat:typing", handleTyping);
    socket.on("disconnect", handleDisconnect);

    return () => {
      socket.off("chat:presence", handlePresence);
      socket.off("chat:presence:list", handlePresenceList);
      socket.off("chat:typing", handleTyping);
      socket.off("disconnect", handleDisconnect);

      incomingTypingTimersRef.current.forEach((timer) => clearTimeout(timer));
      incomingTypingTimersRef.current.clear();
    };
  }, [socket, currentUserId]);

  // STOP TYPING WHEN LEAVING CONVERSATION
  useEffect(() => {
    return () => {
      clearTimeout(typingTimerRef.current);

      if (socket?.connected && typingConversationRef.current) {
        socket.emit("chat:typing", {
          conversationId: typingConversationRef.current,
          typing: false,
        });
      }

      typingConversationRef.current = null;
      typingSentRef.current = 0;
    };
  }, [socket, selectedId]);

  // ==========================================================
  // MARK AS READ
  // ==========================================================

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
      if (request === openRequestRef.current) readLock.current = false;
    }
  };

  useEffect(() => {
    if (!selectedId || messageLoading || !pageVisible || !isChatVisible()) return;

    const timer = setTimeout(() => {
      markRead(selectedId, messages);
    }, 350);

    return () => clearTimeout(timer);
  }, [selectedId, messages, messageLoading, mobileChat, pageVisible]);

  // ==========================================================
  // OPEN CONVERSATION
  // ==========================================================

  const openConversation = async (conversation) => {
    if (sendLock.current || recallLock.current) return;

    const id = getId(conversation);
    if (!id) return;

    stopTyping();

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
    setSelectedFiles([]);
    setUploadProgress(0);
    setRecallTarget(null);
    setRecallError("");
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

      const items = mergeMessages(messagesResult.data || [], realtimeBufferRef.current);
      const merged = readBufferRef.current.reduce(applyReadReceipt, items);

      realtimeBufferRef.current = [];
      readBufferRef.current = [];

      setSelected(detailResult.data);
      setMessages(merged);
      setMessagePagination(messagesResult.pagination || null);

      scrollBottom();
    } catch (error) {
      if (request === openRequestRef.current) setChatError(getErrorMessage(error));
    } finally {
      if (request === openRequestRef.current) {
        loadingLock.current = false;
        setMessageLoading(false);
        runPendingSync();
      }
    }
  };

  // ==========================================================
  // START CONVERSATION
  // ==========================================================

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

  const openContacts = () => {
    stopTyping();

    setContactSearch("");
    setContactKeyword("");
    setContactPage(1);
    setContacts([]);
    setContactPagination(null);
    setContactError("");
    setContactOpen(true);
  };

  // ==========================================================
  // LOAD OLDER MESSAGES
  // ==========================================================

  const loadOlderMessages = async () => {
    if (!selectedId || olderLock.current || loadingLock.current || syncLock.current || sendLock.current) return;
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
      const result = await chatApi.messages(id, { before, limit: MESSAGE_LIMIT });

      if (request !== openRequestRef.current) return;

      setMessages((previous) => mergeMessages(result.data || [], previous));
      setMessagePagination(result.pagination || null);

      requestAnimationFrame(() => {
        if (messageListRef.current && selectedIdRef.current === id) {
          messageListRef.current.scrollTop = previousTop + messageListRef.current.scrollHeight - previousHeight;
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

  // ============================================================
  // SELECT ATTACHMENTS
  // ============================================================

  const handleSelectFiles = (event) => {
    const files = Array.from(event.target.files || []);

    event.target.value = "";

    if (!files.length || sending || sendLock.current) return;

    setChatError("");

    const nextFiles = [...selectedFiles];
    const errors = [];

    let totalSize = nextFiles.reduce((sum, item) => sum + item.file.size, 0);

    for (const file of files) {
      const extension = getFileExtension(file.name);

      if (![...CHAT_IMAGE_TYPES, ...CHAT_DOCUMENT_TYPES].includes(extension)) {
        errors.push(`File "${file.name}" không được hỗ trợ.`);
        continue;
      }

      if (!file.size) {
        errors.push(`File "${file.name}" không có nội dung.`);
        continue;
      }

      if (file.size > MAX_CHAT_FILE_SIZE) {
        errors.push(`File "${file.name}" vượt quá 10 MB.`);
        continue;
      }

      const duplicated = nextFiles.some((item) =>
        item.file.name === file.name &&
        item.file.size === file.size &&
        item.file.lastModified === file.lastModified
      );

      if (duplicated) continue;

      if (nextFiles.length >= MAX_CHAT_FILES) {
        errors.push("Chỉ được gửi tối đa 5 file mỗi tin nhắn.");
        break;
      }

      if (totalSize + file.size > MAX_CHAT_TOTAL_SIZE) {
        errors.push("Tổng dung lượng file không được vượt quá 20 MB.");
        continue;
      }

      nextFiles.push({
        id: ++nextFileIdRef.current,
        file,
      });

      totalSize += file.size;
    }

    setSelectedFiles(nextFiles);

    if (errors.length) {
      setChatError(errors.join(" "));
    }
  };

  const removeSelectedFile = (id) => {
    if (sending || sendLock.current) return;

    setSelectedFiles((previous) => previous.filter((item) => item.id !== id));

    setChatError("");
  };

  const clearSelectedFiles = () => {
    if (sending || sendLock.current) return;

    setSelectedFiles([]);
    setChatError("");
  };

  // ============================================================
  // SEND MESSAGE & ATTACHMENTS
  // ============================================================

  const sendMessage = async (event) => {
    event?.preventDefault();

    const content = draft.trim();
    const files = selectedFiles.map((item) => item.file);

    if (
      !selectedId ||
      (!content && !files.length) ||
      !selected?.canSendMessage ||
      sendLock.current ||
      loadingLock.current ||
      olderLock.current
    ) return;

    if (content.length > 5000) {
      setChatError("Tin nhắn không được vượt quá 5000 ký tự.");
      return;
    }

    if (files.length > MAX_CHAT_FILES) {
      setChatError("Chỉ được gửi tối đa 5 file mỗi tin nhắn.");
      return;
    }

    if (files.some((file) => file.size > MAX_CHAT_FILE_SIZE)) {
      setChatError("Mỗi file không được vượt quá 10 MB.");
      return;
    }

    const totalSize = files.reduce((sum, file) => sum + file.size, 0);

    if (totalSize > MAX_CHAT_TOTAL_SIZE) {
      setChatError("Tổng dung lượng file không được vượt quá 20 MB.");
      return;
    }

    const id = selectedId;
    const request = openRequestRef.current;

    sendLock.current = true;

    stopTyping();

    setSending(true);
    setUploadProgress(0);
    setChatError("");

    try {
      const result = await chatApi.sendMessage(id, content, files, (progressEvent) => {
        if (!progressEvent.total) return;

        const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);

        if (request === openRequestRef.current) {
          setUploadProgress(Math.min(100, percent));
        }
      });

      const message = result.data;

      if (!message?._id) {
        throw new Error("Không nhận được thông tin tin nhắn.");
      }

      if (selectedIdRef.current === id && request === openRequestRef.current) {
        if (syncLock.current) {
          realtimeBufferRef.current = mergeMessages(realtimeBufferRef.current, [message]);
        }

        setMessages((previous) => mergeMessages(previous, [message]));

        setDraft("");
        setSelectedFiles([]);
        setUploadProgress(0);

        scrollBottom();
      }

      // Cập nhật nội dung tin nhắn cuối cùng.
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
            lastMessagePreview: getAttachmentPreview(content, message.attachments || []),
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
      setUploadProgress(0);

      runPendingSync();

      requestAnimationFrame(() => composerRef.current?.focus());
    }
  };

  const handleComposerKey = (event) => {
    if (event.nativeEvent.isComposing) return;

    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  };

  // ============================================================
  // RECALL MESSAGE
  // ============================================================

  const openRecallDialog = (message) => {
    if (!message?._id || message.deletedAt || recallLock.current) return;
    if (getId(message.sender) !== currentUserId) return;

    setRecallError("");
    setRecallTarget(message);
  };

  const closeRecallDialog = () => {
    if (recallLock.current) return;

    setRecallTarget(null);
    setRecallError("");
  };

  const confirmRecallMessage = async () => {
    if (!selectedId || !recallTarget?._id || recallLock.current) return;

    const id = selectedId;
    const messageId = getId(recallTarget);
    const request = openRequestRef.current;

    recallLock.current = true;

    setRecalling(true);
    setRecallError("");

    try {
      const result = await chatApi.recallMessage(id, messageId);

      const message = result.data;

      if (!message?._id || !message.deletedAt) {
        throw new Error("Không nhận được trạng thái thu hồi.");
      }

      if (selectedIdRef.current === id && request === openRequestRef.current) {
        if (loadingLock.current || syncLock.current) {
          realtimeBufferRef.current = mergeMessages(realtimeBufferRef.current, [message]);
        }

        setMessages((previous) => mergeMessages(previous, [message]));
      }

      // Cập nhật danh sách trò chuyện và số tin chưa đọc.
      scheduleListRefresh();
      refreshUnread();

      setRecallTarget(null);
    } catch (error) {
      setRecallError(getErrorMessage(error));
    } finally {
      recallLock.current = false;
      setRecalling(false);
    }
  };

  // ==========================================================
  // SYNC CURRENT MESSAGES
  // ==========================================================

  const syncCurrentMessages = async () => {
    const id = selectedIdRef.current;

    if (!id) return;

    if (loadingLock.current || olderLock.current || syncLock.current || sendLock.current) {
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

      if (selectedIdRef.current !== id || request !== openRequestRef.current || sequence !== syncSequenceRef.current) return;

      const latest = mergeMessages(result.data || [], realtimeBufferRef.current);
      const receipts = [...readBufferRef.current];
      const previousMessages = messagesRef.current;

      const latestIds = new Set(latest.map(getId));
      const hasOverlap = previousMessages.some((message) => latestIds.has(getId(message)));
      const preserveHistory = previousMessages.length > 0 && hasOverlap;

      setSelected(detail.data);

      setMessages((previous) => {
        const merged = preserveHistory ? mergeMessages(previous, latest) : mergeMessages(latest);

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
      if (request === openRequestRef.current) setChatError(getErrorMessage(error));
    } finally {
      if (request === openRequestRef.current && sequence === syncSequenceRef.current) {
        syncLock.current = false;
        setSyncing(false);
        runPendingSync();
      }
    }
  };

  // ============================================================
  // RECEIVE REALTIME MESSAGE
  // ============================================================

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

    // Thu hồi không phải tin nhắn mới nên không tự cuộn xuống.
    if (message.deletedAt) {
      refreshUnread();
      return;
    }

    if (shouldScroll || getId(message.sender) === currentUserId) {
      scrollBottom();
    }
  };

  // ==========================================================
  // RECEIVE READ RECEIPT
  // ==========================================================

  const handleRealtimeRead = (event) => {
    scheduleListRefresh();

    if (selectedIdRef.current !== getId(event.conversationId)) return;

    if (loadingLock.current || syncLock.current) {
      readBufferRef.current.push(event);
    }

    const hasAnchor = messagesRef.current.some((message) => getId(message) === getId(event.throughMessageId));

    if (!hasAnchor && !loadingLock.current) scheduleMessageSync();

    setMessages((previous) => applyReadReceipt(previous, event));
  };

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
      stopTyping,
    };
  });

  // ==========================================================
  // SHARED SOCKET CONNECTION
  // ==========================================================

  useEffect(() => {
    if (!socket || !currentUserId) return;

    const handleConnect = () => {
      refreshList();
      scheduleMessageSync();
    };

    const handleMessage = (event) => {
      realtimeHandlersRef.current.message?.(event);
    };

    const handleRead = (event) => {
      realtimeHandlersRef.current.read?.(event);
    };

    const handleConversation = () => {
      realtimeHandlersRef.current.conversation?.();
    };

    const onVisibilityChange = () => {
      const visible = document.visibilityState === "visible";

      setPageVisible(visible);

      if (visible) {
        refreshList();
        scheduleMessageSync();
      } else {
        realtimeHandlersRef.current.stopTyping?.();
      }
    };

    socket.on("connect", handleConnect);
    socket.on("chat:message", handleMessage);
    socket.on("chat:read", handleRead);
    socket.on("chat:conversation", handleConversation);

    document.addEventListener("visibilitychange", onVisibilityChange);

    if (socket.connected) handleConnect();

    return () => {
      clearTimeout(syncTimerRef.current);
      clearTimeout(listTimerRef.current);

      socket.off("connect", handleConnect);
      socket.off("chat:message", handleMessage);
      socket.off("chat:read", handleRead);
      socket.off("chat:conversation", handleConversation);

      document.removeEventListener("visibilitychange", onVisibilityChange);

      if (syncLock.current) pendingSyncRef.current = true;
    };
  }, [socket, currentUserId]);

  // ==========================================================
  // FALLBACK POLLING
  // ==========================================================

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
      if (event.key === "Escape" && !createLock.current) setContactOpen(false);
    };

    window.addEventListener("keydown", handleKey);

    return () => window.removeEventListener("keydown", handleKey);
  }, [contactOpen]);

  // ==========================================================
  // RENDER
  // ==========================================================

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

          <p>{isInstructor ? "Trao đổi và hỗ trợ học viên trong quá trình học tập." : "Trao đổi với giảng viên và giải đáp thắc mắc về khóa học."}</p>
        </div>

        <div className="cgn-chat-header-right">
          <span className={`cgn-chat-connection ${connected ? "connected" : "disconnected"}`}>
            {connected ? <Wifi size={15} /> : <WifiOff size={15} />}
            {connected ? "Đã kết nối" : "Mất kết nối realtime"}
          </span>

          <div className="cgn-chat-page-icon"><MessageCircle size={33} strokeWidth={1.7} /></div>
        </div>
      </header>

      <div className={`cgn-chat-workspace ${mobileChat ? "mobile-chat-open" : ""}`}>

        {/* CONVERSATION SIDEBAR */}
        <aside className="cgn-chat-sidebar">
          <div className="cgn-chat-sidebar-header">
            <div>
              <h2>
                Trò chuyện
                {unreadTotal > 0 && <span className="cgn-chat-unread-total">{unreadTotal > 99 ? "99+" : unreadTotal}</span>}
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

            <input placeholder="Tìm cuộc trò chuyện..." value={conversationSearch} onChange={(event) => setConversationSearch(event.target.value)} maxLength={120} aria-label="Tìm cuộc trò chuyện" />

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
                <span>{conversationKeyword ? "Không tìm thấy kết quả phù hợp." : "Bắt đầu nhắn tin với người liên hệ."}</span>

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

                  <Avatar user={item.otherUser} showStatus={connected && Object.prototype.hasOwnProperty.call(onlineUsers, getId(item))} online={connected && onlineUsers[getId(item)] === true} />

                  <div className="cgn-chat-conversation-info">
                    <div className="cgn-chat-conversation-top">
                      <strong>{item.otherUser?.fullName || "Người dùng"}</strong>
                      <time>{conversationTime(item.lastMessageAt || item.createdAt)}</time>
                    </div>

                    <div className="cgn-chat-conversation-bottom">
                      <span className={item.unreadCount > 0 ? "unread-preview" : ""}>
                        {isConversationTyping(getId(item)) ? (
                          <span className="cgn-chat-typing-preview">Đang nhập...</span>
                        ) : (
                          item.lastMessagePreview || "Bắt đầu cuộc trò chuyện"
                        )}
                      </span>

                      {item.unreadCount > 0 && (
                        <b className="cgn-chat-unread">{item.unreadCount > 99 ? "99+" : item.unreadCount}</b>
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
              <div className="cgn-chat-welcome-icon"><MessagesSquare size={52} strokeWidth={1.4} /></div>

              <h2>Chào mừng đến với Tin nhắn</h2>

              <p>Chọn một cuộc trò chuyện hoặc bắt đầu trao đổi với {isInstructor ? "học viên" : "giảng viên"} của bạn.</p>

              <button type="button" className="cgn-chat-btn" onClick={openContacts}>
                <SquarePen size={17} /> Bắt đầu trò chuyện
              </button>
            </div>
          ) : (
            <>
              {/* CHAT HEADER */}
              <header className="cgn-chat-main-header">
                <button type="button" className="cgn-chat-icon-btn cgn-chat-mobile-back" aria-label="Quay lại" onClick={() => {
                  stopTyping();
                  setMobileChat(false);
                }}>
                  <ArrowLeft size={21} />
                </button>

                <Avatar user={selected.otherUser} large showStatus={presenceKnown} online={selectedOnline} />

                <div className="cgn-chat-person">
                  <h3>{selected.otherUser?.fullName || "Người dùng"}</h3>

                  <div className="cgn-chat-person-status">
                    <span>{isInstructor ? "Học viên" : "Giảng viên"}</span>
                    <span className="cgn-chat-status-separator">·</span>

                    <span className={selectedOnline ? "cgn-chat-online-text" : "cgn-chat-offline-text"}>
                      {!presenceKnown ? "Chưa xác định" : selectedOnline ? "Đang hoạt động" : "Không hoạt động"}
                    </span>
                  </div>
                </div>

                <button type="button" className="cgn-chat-icon-btn" title="Cập nhật tin nhắn" aria-label="Cập nhật tin nhắn" disabled={sending || messageLoading || syncing || olderLoading} onClick={refreshCurrentChat}>
                  <RefreshCw size={18} className={messageLoading || syncing ? "cgn-chat-spin" : ""} />
                </button>
              </header>

              {/* CHAT ERROR */}
              {chatError && (
                <div className="cgn-chat-error"><Alert>{chatError}</Alert></div>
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
                      <button type="button" className="cgn-chat-load-older" disabled={olderLoading || sending || syncing} onClick={loadOlderMessages}>
                        {olderLoading ? <RefreshCw size={14} className="cgn-chat-spin" /> : <ChevronUp size={15} />}
                        {olderLoading ? "Đang tải..." : "Tải tin nhắn cũ"}
                      </button>
                    )}

                    {messages.length === 0 ? (
                      <div className="cgn-chat-small-empty conversation-empty">
                        <MessageCircle size={35} />

                        <strong>{chatError ? "Không thể tải cuộc trò chuyện" : "Bắt đầu cuộc trò chuyện"}</strong>

                        <span>{chatError ? "Vui lòng thử cập nhật lại." : "Hãy gửi lời chào đầu tiên."}</span>

                        {chatError && (
                          <button type="button" className="cgn-chat-btn" onClick={refreshCurrentChat}>Thử lại</button>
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

                           <MessageBubble message={message} currentUserId={currentUserId} conversationId={selectedId} onRecall={openRecallDialog} recalling={recalling} />
                          </div>
                        );
                      })
                    )}
                  </>
                )}
              </div>

              {/* TYPING INDICATOR */}
              {selectedTyping && !messageLoading && selected.canSendMessage && (
                <div className="cgn-chat-typing-indicator" role="status">
                  <div className="cgn-chat-typing-dots">
                    <span />
                    <span />
                    <span />
                  </div>

                  <span>{selected.otherUser?.fullName || "Người dùng"} đang nhập tin nhắn...</span>
                </div>
              )}

              {/* MESSAGE COMPOSER */}
              {!messageLoading && !selected.canSendMessage ? (
                <div className="cgn-chat-locked">
                  <Lock size={17} />
                  <span>Cuộc trò chuyện hiện không cho phép gửi tin nhắn mới.</span>
                </div>
              ) : (
                <form className="cgn-chat-composer cgn-chat-composer-with-files" onSubmit={sendMessage}>

                  {/* FILE INPUT */}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={CHAT_DOCUMENT_TYPES.join(",")}
                    multiple
                    hidden
                    onChange={handleSelectFiles}
                  />

                  {/* IMAGE INPUT */}
                  <input
                    ref={imageInputRef}
                    type="file"
                    accept={CHAT_IMAGE_TYPES.join(",")}
                    multiple
                    hidden
                    onChange={handleSelectFiles}
                  />

                  {/* SELECTED FILES */}
                  {selectedFiles.length > 0 && (
                    <div className="cgn-chat-selected-files">
                      <div className="cgn-chat-selected-files-header">
                        <span>
                          Tệp đính kèm ({selectedFiles.length}/{MAX_CHAT_FILES}) · {formatFileSize(selectedFiles.reduce((sum, item) => sum + item.file.size, 0))}
                        </span>

                        <button type="button" className="cgn-chat-clear-files" disabled={sending} onClick={clearSelectedFiles}>
                          Xóa tất cả
                        </button>
                      </div>

                      <div className="cgn-chat-selected-files-list">
                        {selectedFiles.map((item) => (
                          <SelectedFilePreview key={item.id} item={item} disabled={sending} onRemove={removeSelectedFile} />
                        ))}
                      </div>
                    </div>
                  )}

                  {/* UPLOAD PROGRESS */}
                  {sending && selectedFiles.length > 0 && (
                    <div className="cgn-chat-upload-progress" role="status">
                      <div className="cgn-chat-upload-progress-label">
                        <span>{uploadProgress >= 100 ? "Đang xử lý file trên máy chủ..." : "Đang tải file lên..."}</span>
                        <strong>{uploadProgress}%</strong>
                      </div>

                      <div className="cgn-chat-progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={uploadProgress}>
                        <div className="cgn-chat-progress-bar" style={{ width: `${uploadProgress}%` }} />
                      </div>
                    </div>
                  )}

                  {/* COMPOSER ROW */}
                  <div className="cgn-chat-composer-row">

                    {/* ATTACHMENT BUTTONS */}
                    <div className="cgn-chat-composer-tools">
                      <button
                        type="button"
                        className="cgn-chat-tool-button"
                        title="Gửi tài liệu"
                        aria-label="Gửi tài liệu"
                        disabled={sending || messageLoading || !selected.canSendMessage || selectedFiles.length >= MAX_CHAT_FILES}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <Paperclip size={21} strokeWidth={1.9} />
                      </button>

                      <button
                        type="button"
                        className="cgn-chat-tool-button"
                        title="Gửi hình ảnh"
                        aria-label="Gửi hình ảnh"
                        disabled={sending || messageLoading || !selected.canSendMessage || selectedFiles.length >= MAX_CHAT_FILES}
                        onClick={() => imageInputRef.current?.click()}
                      >
                        <ImagePlus size={22} strokeWidth={1.9} />
                      </button>
                    </div>

                    {/* MESSAGE INPUT */}
                    <div className="cgn-chat-composer-input">
                      <textarea
                        ref={composerRef}
                        rows={2}
                        value={draft}
                        maxLength={5000}
                        disabled={sending || messageLoading}
                        onChange={handleDraftChange}
                        onBlur={stopTyping}
                        onKeyDown={handleComposerKey}
                        placeholder="Nhập tin nhắn..."
                        aria-label="Nội dung tin nhắn"
                      />

                      <div className="cgn-chat-composer-hint">
                        <span>Enter để gửi · Shift + Enter để xuống dòng</span>
                        <span>{draft.length}/5000</span>
                      </div>
                    </div>

                    {/* SEND BUTTON */}
                    <button
                      type="submit"
                      className="cgn-chat-send"
                      title="Gửi tin nhắn"
                      aria-label="Gửi tin nhắn"
                      disabled={(!draft.trim() && !selectedFiles.length) || sending || messageLoading || olderLoading || !selected.canSendMessage}
                    >
                      {sending
                        ? <RefreshCw size={21} className="cgn-chat-spin" />
                        : <Send size={21} />}
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </section>
      </div>

      {/* RECALL MESSAGE DIALOG */}
      {recallTarget && (
        <div className="cgn-chat-recall-overlay" onMouseDown={(event) => {
          if (event.target === event.currentTarget) closeRecallDialog();
        }}>
          <section className="cgn-chat-recall-dialog" role="alertdialog" aria-modal="true" aria-labelledby="cgn-recall-title">

            <div className="cgn-chat-recall-header">
              <div className="cgn-chat-recall-icon">
                <AlertTriangle size={27} strokeWidth={1.8} />
              </div>

              <button type="button" className="cgn-chat-recall-close" disabled={recalling} onClick={closeRecallDialog} aria-label="Đóng">
                <X size={20} />
              </button>
            </div>

            <h2 id="cgn-recall-title">Thu hồi tin nhắn?</h2>

            <p>Tin nhắn sẽ được thu hồi đối với cả bạn và người nhận. Bạn không thể hoàn tác hành động này.</p>

            {/* MESSAGE PREVIEW */}
            <div className="cgn-chat-recall-preview">
              {recallTarget.content && (
                <span>{recallTarget.content.length > 120 ? `${recallTarget.content.slice(0, 120)}...` : recallTarget.content}</span>
              )}

              {recallTarget.attachments?.length > 0 && (
                <div className="cgn-chat-recall-files">
                  <Paperclip size={16} />
                  <span>{recallTarget.attachments.length} tệp đính kèm</span>
                </div>
              )}
            </div>

            {recallTarget.attachments?.length > 0 && (
              <p className="cgn-chat-recall-warning">
                Các tệp đính kèm cũng sẽ bị xóa khỏi hệ thống lưu trữ.
              </p>
            )}

            <Alert>{recallError}</Alert>

            <div className="cgn-chat-recall-footer">
              <button type="button" className="cgn-chat-recall-cancel" onClick={closeRecallDialog} disabled={recalling}>
                Hủy
              </button>

              <button type="button" className="cgn-chat-recall-confirm" onClick={confirmRecallMessage} disabled={recalling}>
                {recalling ? <RefreshCw size={17} className="cgn-chat-spin" /> : <Undo2 size={17} />}
                {recalling ? "Đang thu hồi..." : "Thu hồi"}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* NEW CONVERSATION DIALOG */}
      {contactOpen && (
        <div className="cgn-chat-overlay" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !creating) setContactOpen(false);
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

              <input autoFocus placeholder="Tìm theo tên hoặc khóa học..." value={contactSearch} maxLength={120} onChange={(event) => setContactSearch(event.target.value)} aria-label="Tìm người liên hệ" />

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

                  <span>{contactKeyword ? "Hãy thử từ khóa khác." : isInstructor ? "Chưa có học viên đăng ký khóa học của bạn." : "Bạn cần đăng ký khóa học để nhắn tin với giảng viên."}</span>
                </div>
              ) : (
                contacts.map((contact) => (
                  <button key={contact._id} type="button" className="cgn-chat-contact" disabled={creating} onClick={() => startConversation(contact)}>
                    <Avatar user={contact} />

                    <div className="cgn-chat-contact-info">
                      <strong>{contact.fullName}</strong>
                      <span>{contact.courses?.map((course) => course.title).join(" · ") || "Khóa học"}</span>
                    </div>

                    {creating ? <RefreshCw size={18} className="cgn-chat-spin" /> : <MessageCircle size={19} />}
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