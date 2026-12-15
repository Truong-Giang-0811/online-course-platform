
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Heart } from "lucide-react";

import { wishlistApi } from "../api/services";
import { useAuth } from "../context/auth-context";
import { getErrorMessage } from "../api/client";

import "./FavoriteHeart.css";

// ============================================================
// SHARED WISHLIST STORE
// Đồng bộ trạng thái yêu thích giữa tất cả component.
// ============================================================

const wishlistStore = {
  userId: "",
  ids: new Set(),
  loaded: false,
  loadingPromise: null,
  busyIds: new Set(),
  listeners: new Set(),
  version: 0,
};

const notifyListeners = () => {
  wishlistStore.listeners.forEach((listener) => {
    listener();
  });
};

const subscribe = (listener) => {
  wishlistStore.listeners.add(listener);

  return () => {
    wishlistStore.listeners.delete(listener);
  };
};

const resetStore = (userId) => {
  if (wishlistStore.userId === userId) return;

  wishlistStore.userId = userId;
  wishlistStore.ids = new Set();
  wishlistStore.loaded = false;
  wishlistStore.loadingPromise = null;
  wishlistStore.busyIds = new Set();
  wishlistStore.version += 1;

  notifyListeners();
};

const getIdsFromResponse = (response) => {
  const items = response?.data?.items;

  if (!Array.isArray(items)) return null;

  return new Set(
    items
      .map((item) =>
        String(item?.course?._id || item?.course || item?._id || "")
      )
      .filter(Boolean)
  );
};

// ============================================================
// LOAD WISHLIST
// ============================================================

const loadWishlist = async (force = false) => {
  if (!wishlistStore.userId) return;

  // Đợi request đang chạy xong trước khi tải lại.
  if (wishlistStore.loadingPromise) {
    if (!force) return wishlistStore.loadingPromise;

    try {
      await wishlistStore.loadingPromise;
    } catch {
      // Request trước có thể thất bại; vẫn thử tải lại.
    }
  }

  if (!force && wishlistStore.loaded) return;

  const requestedUserId = wishlistStore.userId;
  const requestedVersion = wishlistStore.version;

  const request = wishlistApi.get()
    .then((response) => {
      if (
        wishlistStore.userId !== requestedUserId ||
        wishlistStore.version !== requestedVersion
      ) {
        return;
      }

      wishlistStore.ids = getIdsFromResponse(response) || new Set();
      wishlistStore.loaded = true;

      notifyListeners();
    });

  wishlistStore.loadingPromise = request;

  try {
    await request;
  } finally {
    if (wishlistStore.loadingPromise === request) {
      wishlistStore.loadingPromise = null;
    }
  }
};

// ============================================================
// FAVORITE HEART COMPONENT
// ============================================================

export default function FavoriteHeart({
  courseId,
  className = "",
  showLabel = false,
}) {
  const navigate = useNavigate();
  const { user } = useAuth();

  const userId = String(user?._id || user?.id || "");
  const id = String(courseId || "");

  const isStudent = user?.role === "student";

  const [liked, setLiked] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // ==========================================================
  // SYNC STATE
  // ==========================================================

  const syncState = useCallback(() => {
    if (!isStudent || !userId) {
      setLiked(false);
      setReady(true);
      setBusy(false);
      return;
    }

    if (wishlistStore.userId !== userId) {
      setLiked(false);
      setReady(false);
      setBusy(false);
      return;
    }

    setLiked(wishlistStore.ids.has(id));
    setReady(wishlistStore.loaded);
    setBusy(wishlistStore.busyIds.has(id));
  }, [id, isStudent, userId]);

  // ==========================================================
  // INITIAL LOAD AND SUBSCRIPTION
  // ==========================================================

  useEffect(() => {
    let active = true;

    if (!isStudent || !userId) {
      syncState();
      return;
    }

    resetStore(userId);

    const listener = () => {
      if (active) syncState();
    };

    const unsubscribe = subscribe(listener);

    listener();

    loadWishlist().catch((err) => {
      if (!active) return;

      setError(
        getErrorMessage(
          err,
          "Không thể tải danh sách yêu thích."
        )
      );
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [isStudent, userId, syncState]);

  // ==========================================================
  // EXTERNAL WISHLIST CHANGE
  // Ví dụ: Xóa khóa học bằng nút thùng rác ở WishlistPage.
  // ==========================================================

  useEffect(() => {
    if (!isStudent || !userId) return;

    let active = true;

    const handleExternalChange = async () => {
      try {
        await loadWishlist(true);

        if (active) {
          setError("");
        }
      } catch (err) {
        if (active) {
          setError(
            getErrorMessage(
              err,
              "Không thể đồng bộ danh sách yêu thích."
            )
          );
        }
      }
    };

    window.addEventListener(
      "cgn-wishlist-changed",
      handleExternalChange
    );

    return () => {
      active = false;

      window.removeEventListener(
        "cgn-wishlist-changed",
        handleExternalChange
      );
    };
  }, [isStudent, userId]);

  // ==========================================================
  // TOGGLE FAVORITE
  // ==========================================================

  const toggleFavorite = async (event) => {
    event.preventDefault();
    event.stopPropagation();

    if (!id) return;

    // Chưa đăng nhập -> chuyển tới trang đăng nhập.
    if (!user) {
      navigate("/login", {
        state: {
          from: `/courses/${id}`,
        },
      });
      return;
    }

    // Chỉ học viên được sử dụng wishlist.
    if (!isStudent) return;

    if (
      !ready ||
      busy ||
      wishlistStore.userId !== userId ||
      wishlistStore.busyIds.has(id)
    ) {
      return;
    }

    const wasLiked = wishlistStore.ids.has(id);

    setError("");

    // Đánh dấu request đang thực hiện.
    wishlistStore.busyIds.add(id);

    // Optimistic update: đổi màu ngay khi click.
    const nextIds = new Set(wishlistStore.ids);

    if (wasLiked) {
      nextIds.delete(id);
    } else {
      nextIds.add(id);
    }

    wishlistStore.ids = nextIds;
    wishlistStore.version += 1;

    const mutationVersion = wishlistStore.version;

    notifyListeners();

    try {
      const response = wasLiked
        ? await wishlistApi.remove(id)
        : await wishlistApi.add(id);

      // Nếu Backend trả về toàn bộ wishlist,
      // dùng dữ liệu chính thức để đồng bộ.
      const serverIds = getIdsFromResponse(response);

      if (
        wishlistStore.userId === userId &&
        wishlistStore.version === mutationVersion &&
        serverIds
      ) {
        wishlistStore.ids = serverIds;
        wishlistStore.version += 1;
      }

      setError("");
    } catch (err) {
      if (wishlistStore.userId === userId) {
        // Rollback đúng khóa học khi request thất bại.
        const rollbackIds = new Set(wishlistStore.ids);

        if (wasLiked) {
          rollbackIds.add(id);
        } else {
          rollbackIds.delete(id);
        }

        wishlistStore.ids = rollbackIds;
        wishlistStore.version += 1;
      }

      setError(
        getErrorMessage(
          err,
          "Không thể cập nhật yêu thích."
        )
      );
    } finally {
      if (wishlistStore.userId === userId) {
        wishlistStore.busyIds.delete(id);
        notifyListeners();
      }
    }
  };

  // ==========================================================
  // RETRY LOADING
  // ==========================================================

  const retryLoading = async () => {
    if (!isStudent || !userId) return;

    setError("");

    try {
      await loadWishlist(true);
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          "Không thể tải danh sách yêu thích."
        )
      );
    }
  };

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <div className={`favorite-heart-wrap ${className}`}>
      <button
        type="button"
        className={`favorite-heart ${liked ? "is-liked" : ""}`}
        onClick={toggleFavorite}
        disabled={busy || (isStudent && !ready)}
        aria-pressed={liked}
        aria-label={
          liked
            ? "Bỏ khóa học khỏi danh sách yêu thích"
            : "Thêm khóa học vào danh sách yêu thích"
        }
        title={liked ? "Bỏ yêu thích" : "Thêm vào yêu thích"}
      >
        <Heart
          size={20}
          fill={liked ? "currentColor" : "none"}
          strokeWidth={2}
        />

        {showLabel && (
          <span>
            {liked ? "Đã yêu thích" : "Yêu thích"}
          </span>
        )}
      </button>

      {error && (
        <div className="favorite-heart-error" role="alert">
          <span>{error}</span>

          {isStudent && !ready && (
            <button type="button" onClick={retryLoading}>
              Thử lại
            </button>
          )}
        </div>
      )}
    </div>
  );
}
