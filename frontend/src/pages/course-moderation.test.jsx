import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import CourseDetailPage from "./CourseDetailPage";
import CoursesPage from "./CoursesPage";

const api = vi.hoisted(() => ({
  get: vi.fn(),
  list: vi.fn(),
  unpublish: vi.fn(),
  reviewModeration: vi.fn(),
}));

vi.mock("../context/auth-context", () => {
  const user = { id: "admin", role: "admin" };
  return { useAuth: () => ({ user }) };
});

vi.mock("../api/services", () => ({
  cartApi: {},
  categoryApi: { list: async () => ({ data: [] }) },
  courseApi: { get: api.get, list: api.list, unpublish: api.unpublish },
  discoveryApi: {},
  enrollmentApi: {},
  instructorApi: { list: async () => ({ data: [] }) },
  lessonApi: {
    list: async () => ({
      data: [{ _id: "lesson", title: "Bài học mẫu", moderationStatus: "needs_review", updatedAt: "2026-12-12T00:00:00.000Z" }],
    }),
    reviewModeration: api.reviewModeration,
  },
  sectionApi: { list: async () => ({ data: [{ _id: "section", title: "Chương mẫu" }] }) },
  wishlistApi: {},
}));

const pendingCourse = {
  _id: "course",
  title: "Khóa học mẫu",
  status: "pending",
  moderationStatus: "needs_review",
  price: 0,
};

beforeEach(() => {
  vi.clearAllMocks();
  api.get.mockResolvedValue({ data: pendingCourse });
  api.list.mockResolvedValue({ data: [pendingCourse] });
  api.unpublish.mockResolvedValue({ message: "Đã rút khóa học về bản nháp." });
  api.reviewModeration.mockResolvedValue({});
});

afterEach(() => vi.restoreAllMocks());

test("the management list can filter and withdraw a course awaiting review", async () => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
  render(<MemoryRouter><CoursesPage /></MemoryRouter>);

  expect(await screen.findByRole("link", { name: "Kiểm duyệt" })).toHaveAttribute("href", "/courses/course");
  fireEvent.change(screen.getByLabelText("Lọc theo trạng thái"), { target: { value: "pending" } });
  await waitFor(() => expect(api.list).toHaveBeenCalledWith(expect.objectContaining({ status: "pending" })));

  fireEvent.click(screen.getByRole("button", { name: "Rút về bản nháp" }));
  await waitFor(() => expect(api.unpublish).toHaveBeenCalledWith("course"));
  expect(await screen.findByText("Đã rút khóa học về bản nháp.")).toBeInTheDocument();
});

test("an admin can approve a flagged lesson in the course curriculum", async () => {
  render(
    <MemoryRouter initialEntries={["/courses/course"]}>
      <Routes><Route path="/courses/:id" element={<CourseDetailPage />} /></Routes>
    </MemoryRouter>
  );

  const summary = await screen.findByText("Chờ quản trị viên duyệt");
  fireEvent.click(summary.closest("summary"));
  fireEvent.click(screen.getByText("Duyệt bài học"));
  await waitFor(() => expect(api.reviewModeration).toHaveBeenCalledWith(
    "course", "section", "lesson",
    { decision: "approved", reason: "", revision: "2026-12-12T00:00:00.000Z" }
  ));
});
