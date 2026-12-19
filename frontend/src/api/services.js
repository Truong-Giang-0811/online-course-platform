
import api from "./client";

// Backend trả về { success, message, data, pagination? }.
const body = (promise) => promise.then((res) => res.data);

// ============================================================
// AUTH
// ============================================================

export const authApi = {
  register: (payload) =>
    body(api.post("/auth/register", payload)),

  registerInstructor: (payload) =>
    body(api.post("/auth/register-instructor", payload)),

  login: (payload) =>
    body(api.post("/auth/login", payload)),

  logout: (refreshToken) =>
    body(api.post("/auth/logout", { refreshToken })),

  logoutAll: () =>
    body(api.post("/auth/logout-all")),

  me: () =>
    body(api.get("/auth/me")),

  google: (payload) =>
    body(api.post("/auth/google", payload)),

  verifyEmail: (payload) =>
    body(api.post("/auth/verify-email", payload)),

  resendVerification: (email) =>
    body(api.post("/auth/resend-verification", { email })),

  forgotPassword: (payload) =>
    body(api.post("/auth/forgot-password", payload)),

  verifyResetCode: (payload) =>
    body(api.post("/auth/forgot-password/verify", payload)),

  resetPassword: (payload) =>
    body(api.post("/auth/reset-password", payload)),

  verifyTwoFactor: (payload) =>
    body(api.post("/auth/2fa/verify", payload)),

  setupTwoFactor: () =>
    body(api.post("/auth/2fa/setup")),

  enableTwoFactor: (code) =>
    body(api.post("/auth/2fa/enable", { code })),

  disableTwoFactor: (code) =>
    body(api.post("/auth/2fa/disable", { code })),
};

// ============================================================
// PROFILE
// ============================================================

export const profileApi = {
  get: () =>
    body(api.get("/profile")),

  update: (payload) =>
    body(api.patch("/profile", payload)),

  changePassword: (payload) =>
    body(api.patch("/profile/password", payload)),
};

// ============================================================
// CATEGORIES
// ============================================================

export const categoryApi = {
  list: (params) =>
    body(api.get("/categories", { params })),

  get: (id) =>
    body(api.get(`/categories/${id}`)),

  create: (payload) =>
    body(api.post("/categories", payload)),

  update: (id, payload) =>
    body(api.put(`/categories/${id}`, payload)),

  setStatus: (id, isActive) =>
    body(
      api.patch(`/categories/${id}/status`, {
        isActive,
      })
    ),

  remove: (id) =>
    body(api.delete(`/categories/${id}`)),
};

// ============================================================
// TAGS
// ============================================================

export const tagApi = {
  list: (params) =>
    body(api.get("/tags", { params })),

  get: (id) =>
    body(api.get(`/tags/${id}`)),

  create: (payload) =>
    body(api.post("/tags", payload)),

  update: (id, payload) =>
    body(api.put(`/tags/${id}`, payload)),

  setStatus: (id, isActive) =>
    body(
      api.patch(`/tags/${id}/status`, {
        isActive,
      })
    ),

  remove: (id) =>
    body(api.delete(`/tags/${id}`)),
};

// ============================================================
// COURSES
// ============================================================

export const courseApi = {
  list: (params) =>
    body(api.get("/courses", { params })),

  mine: (params) =>
    body(api.get("/courses/mine", { params })),

  get: (id) =>
    body(api.get(`/courses/${id}`)),

  create: (payload) =>
    body(api.post("/courses", payload)),

  update: (id, payload) =>
    body(api.put(`/courses/${id}`, payload)),

  remove: (id) =>
    body(api.delete(`/courses/${id}`)),

  publish: (id) =>
    body(api.patch(`/courses/${id}/publish`)),

  unpublish: (id) =>
    body(api.patch(`/courses/${id}/unpublish`)),
};

// ============================================================
// SECTIONS
// ============================================================

export const sectionApi = {
  list: (courseId) =>
    body(api.get(`/courses/${courseId}/sections`)),

  create: (courseId, payload) =>
    body(
      api.post(
        `/courses/${courseId}/sections`,
        payload
      )
    ),

  update: (courseId, sectionId, payload) =>
    body(
      api.put(
        `/courses/${courseId}/sections/${sectionId}`,
        payload
      )
    ),

  remove: (courseId, sectionId) =>
    body(
      api.delete(
        `/courses/${courseId}/sections/${sectionId}`
      )
    ),

  reorder: (courseId, sectionIds) =>
    body(
      api.put(
        `/courses/${courseId}/sections/reorder`,
        { sectionIds }
      )
    ),
};

// ============================================================
// UPLOADS
// ============================================================

const uploadFile = (path, file) => {
  const formData = new FormData();
  formData.append("file", file);

  return body(api.post(path, formData));
};

export const uploadApi = {
  image: (file) =>
    uploadFile("/uploads/image", file),

  file: (file) =>
    uploadFile("/uploads/file", file),

  video: (file, onUploadProgress) => {
    const formData = new FormData();
    formData.append("file", file);

    return body(
      api.post("/uploads/video", formData, {
        onUploadProgress,
      })
    );
  },
};

// ============================================================
// LESSONS
// ============================================================

const lessonsPath = (courseId, sectionId) =>
  `/courses/${courseId}/sections/${sectionId}/lessons`;

export const lessonApi = {
  list: (courseId, sectionId) =>
    body(api.get(lessonsPath(courseId, sectionId))),

  get: (courseId, sectionId, lessonId) =>

    body(api.get(`${lessonsPath(courseId, sectionId)}/${lessonId}`)),
  askVideo: (courseId, sectionId, lessonId, payload, signal) =>
    body(api.post(`${lessonsPath(courseId, sectionId)}/${lessonId}/ai/chat`, payload, { signal })),
  getModeration: (courseId, sectionId, lessonId) =>
    body(api.get(`${lessonsPath(courseId, sectionId)}/${lessonId}/ai/moderation`)),
  retryModeration: (courseId, sectionId, lessonId) =>
    body(api.post(`${lessonsPath(courseId, sectionId)}/${lessonId}/ai/moderation`)),
  reviewModeration: (courseId, sectionId, lessonId, payload) =>
    body(api.patch(`${lessonsPath(courseId, sectionId)}/${lessonId}/moderation`, payload)),
  create: (courseId, sectionId, payload) => body(api.post(lessonsPath(courseId, sectionId), payload)),
  update: (courseId, sectionId, lessonId, payload) =>
    body(api.put(`${lessonsPath(courseId, sectionId)}/${lessonId}`, payload)),
  remove: (courseId, sectionId, lessonId) =>
    body(
      api.delete(
        `${lessonsPath(courseId, sectionId)}/${lessonId}`
      )
    ),

  reorder: (
    courseId,
    sectionId,
    lessonIds
  ) =>
    body(
      api.put(
        `${lessonsPath(courseId, sectionId)}/reorder`,
        { lessonIds }
      )
    ),
};

// ============================================================
// DISCOVERY
// ============================================================

export const discoveryApi = {
  filters: () =>
    body(api.get("/discovery/filters")),

  list: (params) =>
    body(
      api.get("/discovery/courses", { params })
    ),

  get: (id) =>
    body(
      api.get(`/discovery/courses/${id}`)
    ),
  curriculum: (id) => body(api.get(`/discovery/courses/${id}/curriculum`)),
  previewLesson: (id, sectionId, lessonId) =>
    body(api.get(`/discovery/courses/${id}/sections/${sectionId}/lessons/${lessonId}/preview`)),
};

// ============================================================
// INSTRUCTORS — ADMIN
// ============================================================

export const instructorApi = {
  list: (params) =>
    body(
      api.get("/instructors", { params })
    ),

  stats: () =>
    body(api.get("/instructors/stats")),

  get: (id) =>
    body(api.get(`/instructors/${id}`)),

  update: (id, payload) =>
    body(
      api.put(`/instructors/${id}`, payload)
    ),

  setAccountStatus: (id, status) =>
    body(
      api.patch(
        `/instructors/${id}/account-status`,
        { status }
      )
    ),
};

// ============================================================
// ENROLLMENTS
// ============================================================

export const enrollmentApi = {
  enrollFree: (courseId) =>
    body(
      api.post(`/enrollments/${courseId}`)
    ),

  check: (courseId) =>
    body(
      api.get(`/enrollments/check/${courseId}`)
    ),

  mine: (params) =>
    body(
      api.get("/enrollments/me", { params })
    ),

  get: (id) =>
    body(api.get(`/enrollments/${id}`)),

  list: (params) =>
    body(
      api.get("/enrollments", { params })
    ),

  stats: () =>
    body(api.get("/enrollments/stats")),

  setStatus: (id, status) =>
    body(
      api.patch(
        `/enrollments/${id}/status`,
        { status }
      )
    ),
};

// ============================================================
// CART
// ============================================================

export const cartApi = {
  get: () =>
    body(api.get("/cart")),

  add: (courseId) =>
    body(api.post(`/cart/items/${courseId}`)),

  remove: (courseId) =>
    body(api.delete(`/cart/items/${courseId}`)),

  clear: () =>
    body(api.delete("/cart")),
};

// ============================================================
// WISHLIST
// ============================================================

export const wishlistApi = {
  get: () =>
    body(api.get("/wishlist")),

  add: (courseId) =>
    body(
      api.post(`/wishlist/${courseId}`)
    ),

  remove: (courseId) =>
    body(
      api.delete(`/wishlist/${courseId}`)
    ),
};

// ============================================================
// PAYMENT
// ============================================================

export const paymentApi = {
  createCheckout: (orderId) =>
    body(
      api.post(
        `/payments/orders/${orderId}/checkout`
      )
    ),
  getStatus: (orderId) => body(api.get(`/payments/orders/${orderId}/status`)),
  mine: (params) => body(api.get("/payments/me", { params })),
  getMine: (paymentId) => body(api.get(`/payments/me/${paymentId}`)),
};

// ============================================================
// ORDERS
// ============================================================

export const orderApi = {
  createFromCart: (idempotencyKey) =>
    body(
      api.post(
        "/orders",
        {},
        {
          headers: {
            "Idempotency-Key": idempotencyKey,
          },
        }
      )
    ),

  mine: (params) =>
    body(
      api.get("/orders/me", { params })
    ),

  getMine: (id) =>
    body(
      api.get(`/orders/me/${id}`)
    ),

  cancelMine: (id) =>
    body(
      api.patch(`/orders/me/${id}/cancel`)
    ),

  list: (params) =>
    body(
      api.get("/orders", { params })
    ),

  get: (id) =>
    body(api.get(`/orders/${id}`)),

  stats: () =>
    body(api.get("/orders/stats")),

  cancel: (id) =>
    body(
      api.patch(`/orders/${id}/cancel`)
    ),
};

export const lessonCommentApi = {
  list: (courseId, sectionId, lessonId, page = 1) =>
    body(
      api.get(
        `/courses/${courseId}/sections/${sectionId}/lessons/${lessonId}/comments`,
        { params: { page } }
      )
    ),

  create: (courseId, sectionId, lessonId, payload) =>
    body(
      api.post(
        `/courses/${courseId}/sections/${sectionId}/lessons/${lessonId}/comments`,
        payload
      )
    ),

  remove: (courseId, sectionId, lessonId, commentId) =>
    body(
      api.delete(
        `/courses/${courseId}/sections/${sectionId}/lessons/${lessonId}/comments/${commentId}`
      )
    ),
};

export const learningProgressApi = {
  mine: () => body(api.get("/learning-progress/mine")),
  get: (courseId) => body(api.get(`/learning-progress/${courseId}`)),
  update: (courseId, lessonId, payload) =>
    body(api.patch(`/learning-progress/${courseId}/lessons/${lessonId}`, payload)),
};

// ============================================================
// INSTRUCTOR - STUDENT MANAGEMENT
// ============================================================

export const instructorStudentsApi = {
  overview: () =>
    body(api.get("/courses/mine/overview")),

  list: (courseId, params = {}) =>
    body(
      api.get(`/courses/mine/${courseId}/students`, {
        params,
      })
    ),
};
// ============================================================
// STUDENT MANAGEMENT - ADMIN
// ============================================================

export const studentApi = {
  list: (params) => body(api.get("/students", { params })),

  stats: () => body(api.get("/students/stats")),

  get: (id) => body(api.get(`/students/${id}`)),

  courses: (id, params) => body(api.get(`/students/${id}/courses`, { params })),

  update: (id, payload) => body(api.put(`/students/${id}`, payload)),

  setAccountStatus: (id, status) => body(api.patch(`/students/${id}/account-status`, { status })),
};

// ============================================================
// ADMIN DASHBOARD
// ============================================================

export const dashboardApi = {
  admin: (params) => body(api.get("/dashboard/admin", { params })),
};

// CHAT - INSTRUCTOR & STUDENT
export const chatApi = {
  contacts: (params) => body(api.get("/chat/contacts", { params })),

  conversations: (params) => body(api.get("/chat/conversations", { params })),

  createConversation: (targetUserId) => body(api.post("/chat/conversations", { targetUserId })),

  getConversation: (id) => body(api.get(`/chat/conversations/${id}`)),

  messages: (id, params) => body(api.get(`/chat/conversations/${id}/messages`, { params })),

  // Gửi tin nhắn văn bản hoặc file đính kèm.
  sendMessage: (id, content = "", files = [], onUploadProgress) => {
    if (!files.length) {
      return body(api.post(`/chat/conversations/${id}/messages`, { content }));
    }

    const formData = new FormData();

    formData.append("content", content);

    files.forEach((file) => {
      formData.append("files", file);
    });

    return body(api.post(`/chat/conversations/${id}/messages`, formData, {
      headers: { "Content-Type": undefined },
      onUploadProgress,
      timeout: 180000,
    }));
  },

  // Xem hình ảnh đính kèm.
  getAttachment: (conversationId, messageId, attachmentId, signal) =>
    body(api.get(`/chat/conversations/${conversationId}/messages/${messageId}/attachments/${attachmentId}`, {
      responseType: "blob",
      timeout: 60000,
      signal,
    })),

  // Tải file đính kèm.
  downloadAttachment: (conversationId, messageId, attachmentId, signal) =>
    body(api.get(`/chat/conversations/${conversationId}/messages/${messageId}/attachments/${attachmentId}`, {
      params: { download: 1 },
      responseType: "blob",
      timeout: 60000,
      signal,
    })),

  recallMessage: (conversationId, messageId) =>
    body(api.patch(`/chat/conversations/${conversationId}/messages/${messageId}/recall`)),

  markAsRead: (id, throughMessageId) => body(api.patch(`/chat/conversations/${id}/read`, { throughMessageId })),

  unreadCount: () => body(api.get("/chat/unread-count")),
};
