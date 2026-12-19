import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { createPlaybackTracker } from "../utils/playbackTracker";
import { learningProgressApi } from "../api/services";
import api from "../api/client";
import PublicCurriculum from "./PublicCurriculum";
import LessonPreviewPage from "../pages/LessonPreviewPage";
import TrackedYouTubePlayer from "./TrackedYouTubePlayer";

const videoUrl = "https://www.youtube.com/watch?v=abcdef12345";

afterEach(async () => {
  await act(async () => { cleanup(); });
  vi.useRealTimers();
  vi.restoreAllMocks();
  delete window.YT;
});

describe("playback range tracking", () => {
  it("records playback, not forward seeks, backward seeks or long sampling gaps", () => {
    const tracker = createPlaybackTracker();
    tracker.sample(0, 0, 1);
    tracker.sample(0.5, 500, 1);
    tracker.sample(1, 1000, 1);
    tracker.sample(90, 1250, 1);
    tracker.sample(90.5, 1750, 1);
    tracker.sample(5, 2000, 1);
    tracker.sample(5.5, 2500, 1);
    tracker.sample(20, 22000, 1);
    expect(tracker.takeRanges()).toEqual([{ start: 0, end: 1 }, { start: 90, end: 90.5 }, { start: 5, end: 5.5 }]);
  });

  it("handles playback speed and samples across multiple progress saves", () => {
    const tracker = createPlaybackTracker();
    tracker.sample(10, 0, 2);
    tracker.sample(11, 500, 2);
    expect(tracker.takeRanges()).toEqual([{ start: 10, end: 11 }]);
    tracker.sample(12, 1000, 2);
    tracker.reset();
    tracker.sample(40, 2000, 1);
    expect(tracker.takeRanges()).toEqual([{ start: 11, end: 12 }]);
  });
});

describe("public previews", () => {
  const curriculum = [{ _id: "section", title: "Chương mở đầu", lessons: [
    { _id: "preview", title: "Bài xem thử", durationSeconds: 100, isPreview: true },
    { _id: "locked", title: "Bài trả phí", durationSeconds: 100, isPreview: false },
  ] }];

  it("links the selected preview and does not link locked lessons for guests", async () => {
    vi.spyOn(api, "get").mockResolvedValue({ data: { data: curriculum } });
    render(<MemoryRouter><PublicCurriculum courseId="course" canAccess={false} /></MemoryRouter>);
    const link = await screen.findByRole("link", { name: /Xem thử Bài xem thử/ });
    expect(link).toHaveAttribute("href", "/courses/course/preview/section/preview");
    expect(screen.queryByRole("link", { name: /Bài trả phí/ })).not.toBeInTheDocument();
    expect(screen.getByText("Đã khóa")).toBeInTheDocument();
  });

  it("opens course preview content and handles denial for a locked lesson", async () => {
    const get = vi.spyOn(api, "get").mockResolvedValue({ data: { data: { course: { title: "Course" }, section: { title: "Chapter" }, lesson: { title: "Preview lesson", videoUrl, content: "Public content" } } } });
    const open = (lessonId) => render(<MemoryRouter initialEntries={[`/courses/course/preview/section/${lessonId}`]}><Routes><Route path="/courses/:id/preview/:sectionId/:lessonId" element={<LessonPreviewPage />} /></Routes></MemoryRouter>);
    open("preview");
    expect(await screen.findByRole("heading", { name: "Preview lesson" })).toBeInTheDocument();
    expect(screen.getByTitle("Preview lesson")).toHaveAttribute("src", "https://www.youtube-nocookie.com/embed/abcdef12345");
    expect(screen.getByText("Public content")).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith("/discovery/courses/course/sections/section/lessons/preview/preview");
    cleanup();
    get.mockRejectedValue(new Error("Bài học không được mở để xem thử."));
    open("locked");
    expect(await screen.findByRole("alert")).toHaveTextContent("Bài học không được mở để xem thử.");
    expect(screen.queryByRole("heading", { name: "Preview lesson" })).not.toBeInTheDocument();
  });
});

describe("YouTube player progress integration", () => {
  it("restores the saved position and saves only actually played ranges", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "performance"] });
    let player;
    let events;
    window.YT = { Player: class {
      constructor(_iframe, config) { player = this; events = config.events; this.position = 20; this.state = 5; }
      getVideoUrl() { return videoUrl; }
      getDuration() { return 100; }
      getCurrentTime() { return this.position; }
      getPlayerState() { return this.state; }
      getPlaybackRate() { return 1; }
      destroy() {}
    } };
    const update = vi.spyOn(learningProgressApi, "update").mockResolvedValue({ data: { progress: { completed: false } } });
    render(<TrackedYouTubePlayer courseId="course" lesson={{ _id: "lesson", title: "Tracked YouTube", videoUrl, durationSeconds: 100, videoRevision: 3 }} initialPosition={20} />);
    await act(async () => {});
    expect(new URL(screen.getByTitle("Tracked YouTube").src).searchParams.get("start")).toBe("20");
    await act(async () => { events.onReady({ target: player }); events.onStateChange({ target: player, data: 5 }); });
    expect(update).not.toHaveBeenCalled();
    await act(async () => {
      player.state = 1;
      events.onStateChange({ target: player, data: 1 });
      for (let i = 0; i < 10; i += 1) {
        player.position += 0.25;
        await vi.advanceTimersByTimeAsync(250);
      }
      player.position = 95;
      await vi.advanceTimersByTimeAsync(250);
      for (let i = 0; i < 4; i += 1) {
        player.position += 0.25;
        await vi.advanceTimersByTimeAsync(250);
      }
      player.state = 2;
      events.onStateChange({ target: player, data: 2 });
    });
    const payloads = update.mock.calls.map(([, , payload]) => payload);
    expect(payloads.every((payload) => payload.videoRevision === 3)).toBe(true);
    expect(payloads.some((payload) => payload.playedRange?.start === 20)).toBe(true);
    expect(payloads.some((payload) => payload.playedRange?.start === 95)).toBe(true);
    expect(payloads.every((payload) => !payload.playedRange || payload.playedRange.end - payload.playedRange.start <= 10)).toBe(true);
    expect(payloads.some((payload) => payload.playedRange?.start < 30 && payload.playedRange?.end > 90)).toBe(false);
  });
});
