import api from "./client";

// Backend trả về { success, message, data, pagination? } — các hàm dưới đây trả về body đó.
const body = (promise) => promise.then((res) => res.data);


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
};

export const categoryApi = {
  list: (params) => body(api.get("/categories", { params })),
  get: (id) => body(api.get(`/categories/${id}`)),
  create: (payload) => body(api.post("/categories", payload)),
  update: (id, payload) => body(api.put(`/categories/${id}`, payload)),
  setStatus: (id, isActive) => body(api.patch(`/categories/${id}/status`, { isActive })),
  remove: (id) => body(api.delete(`/categories/${id}`)),
};

export const tagApi = {
  list: (params) => body(api.get("/tags", { params })),
  get: (id) => body(api.get(`/tags/${id}`)),
  create: (payload) => body(api.post("/tags", payload)),
  update: (id, payload) => body(api.put(`/tags/${id}`, payload)),
  setStatus: (id, isActive) => body(api.patch(`/tags/${id}/status`, { isActive })),
  remove: (id) => body(api.delete(`/tags/${id}`)),
};

export const courseApi = {
  list: (params) => body(api.get("/courses", { params })),
  mine: (params) => body(api.get("/courses/mine", { params })),
  get: (id) => body(api.get(`/courses/${id}`)),
  create: (payload) => body(api.post("/courses", payload)),
  update: (id, payload) => body(api.put(`/courses/${id}`, payload)),
  remove: (id) => body(api.delete(`/courses/${id}`)),
  publish: (id) => body(api.patch(`/courses/${id}/publish`)),
  unpublish: (id) => body(api.patch(`/courses/${id}/unpublish`)),
};

export const sectionApi = {
  list: (courseId) => body(api.get(`/courses/${courseId}/sections`)),
  create: (courseId, payload) => body(api.post(`/courses/${courseId}/sections`, payload)),
  update: (courseId, sectionId, payload) =>
    body(api.put(`/courses/${courseId}/sections/${sectionId}`, payload)),
  remove: (courseId, sectionId) => body(api.delete(`/courses/${courseId}/sections/${sectionId}`)),
  reorder: (courseId, sectionIds) =>
    body(api.put(`/courses/${courseId}/sections/reorder`, { sectionIds })),
};

const uploadFile = (path, file) => {
  const formData = new FormData();
  formData.append("file", file);
  return body(api.post(path, formData));
};

export const uploadApi = {
  // Trả về { url, publicId, width, height, sizeBytes }.
  image: (file) => uploadFile("/uploads/image", file),
  // Trả về { name, type, url, sizeBytes } — dùng trực tiếp làm một phần tử resources[] của bài học.
  file: (file) => uploadFile("/uploads/file", file),
  // Video upload có thể lớn; backend stream file tạm và upload lên Cloudinary theo chunk.
  video: (file, onUploadProgress) => {
    const formData = new FormData();
    formData.append("file", file);
    return body(api.post("/uploads/video", formData, { onUploadProgress }));
  },
};

const lessonsPath = (courseId, sectionId) => `/courses/${courseId}/sections/${sectionId}/lessons`;

export const lessonApi = {
  list: (courseId, sectionId) => body(api.get(lessonsPath(courseId, sectionId))),
  get: (courseId, sectionId, lessonId) =>
    body(api.get(`${lessonsPath(courseId, sectionId)}/${lessonId}`)),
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
    body(api.delete(`${lessonsPath(courseId, sectionId)}/${lessonId}`)),
  reorder: (courseId, sectionId, lessonIds) =>
    body(api.put(`${lessonsPath(courseId, sectionId)}/reorder`, { lessonIds })),
};


export const discoveryApi = {
  filters: () => body(api.get("/discovery/filters")),
  list: (params) => body(api.get("/discovery/courses", { params })),
  get: (id) => body(api.get(`/discovery/courses/${id}`)),
};


export const instructorApi = {
  list: (params) =>
    body(api.get("/instructors", { params })),

  stats: () =>
    body(api.get("/instructors/stats")),

  get: (id) =>
    body(api.get(`/instructors/${id}`)),

  update: (id, payload) =>
    body(api.put(`/instructors/${id}`, payload)),

  setAccountStatus: (id, status) =>
    body(
      api.patch(
        `/instructors/${id}/account-status`,
        { status }
      )
    ),
};

export const enrollmentApi = {
  enrollFree: (courseId) => body(api.post(`/enrollments/${courseId}`)),
  check: (courseId) => body(api.get(`/enrollments/check/${courseId}`)),
  mine: (params) => body(api.get("/enrollments/me", { params })),
  get: (id) => body(api.get(`/enrollments/${id}`)),
  list: (params) => body(api.get("/enrollments", { params })),
  stats: () => body(api.get("/enrollments/stats")),
  setStatus: (id, status) => body(api.patch(`/enrollments/${id}/status`, { status })),
};


export const cartApi = {
  get: () => body(api.get("/cart")),
  add: (courseId) => body(api.post(`/cart/items/${courseId}`)),
  remove: (courseId) => body(api.delete(`/cart/items/${courseId}`)),
  clear: () => body(api.delete("/cart")),
};

export const wishlistApi = {
  get: () => body(api.get("/wishlist")),
  add: (courseId) => body(api.post(`/wishlist/${courseId}`)),
  remove: (courseId) => body(api.delete(`/wishlist/${courseId}`)),
};


export const paymentApi = {
  createCheckout: (orderId) => body(api.post(`/payments/orders/${orderId}/checkout`)),
  getStatus: (orderId) => body(api.get(`/payments/orders/${orderId}/status`)),
  mine: (params) => body(api.get("/payments/me", { params })),
  getMine: (paymentId) => body(api.get(`/payments/me/${paymentId}`)),
};

export const orderApi = {
  createFromCart: (idempotencyKey) => body(api.post("/orders", {}, { headers: { "Idempotency-Key": idempotencyKey } })),
  mine: (params) => body(api.get("/orders/me", { params })),
  getMine: (id) => body(api.get(`/orders/me/${id}`)),
  cancelMine: (id) => body(api.patch(`/orders/me/${id}/cancel`)),
  list: (params) => body(api.get("/orders", { params })),
  get: (id) => body(api.get(`/orders/${id}`)),
  stats: () => body(api.get("/orders/stats")),
  cancel: (id) => body(api.patch(`/orders/${id}/cancel`)),
};
