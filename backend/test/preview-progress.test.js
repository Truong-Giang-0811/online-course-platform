import assert from "node:assert/strict";
import { test } from "node:test";
import mongoose from "mongoose";
import { Course, User, InstructorProfile, Section, Lesson, Enrollment, LessonProgress } from "../src/models/index.js";
import { getPublicCurriculum, getPublicLessonPreview } from "../src/services/discovery.service.js";
import { getCourseProgress, updateLessonProgress, progressPercentage } from "../src/services/learning-progress.service.js";

const id = () => String(new mongoose.Types.ObjectId());
const query = (value) => ({
  select() { return this; }, sort() { return this; }, populate() { return this; },
  lean: async () => structuredClone(value),
  then(resolve, reject) { return this.lean().then(resolve, reject); },
});

const matches = (record, filter) => Object.entries(filter).every(([key, value]) => {
  if (value && typeof value === "object" && "$in" in value) return value.$in.includes(record[key]);
  return value === null ? record[key] == null : record[key] === value;
});

function fixture(t) {
  const instructor = { _id: id(), role: "instructor", status: "active" };
  const course = { _id: id(), title: "Course", instructor: instructor._id, category: { _id: id() }, status: "published", moderationStatus: "approved" };
  const section = { _id: id(), course: course._id, title: "Chapter", order: 0 };
  const student = id();
  const lesson = { _id: id(), course: course._id, section: section._id, title: "Video YouTube", videoProvider: "youtube", videoUrl: "https://www.youtube.com/watch?v=abcdef12345", durationSeconds: 100, moderationStatus: "approved", isPreview: true, videoRevision: 0, content: "Preview content", aiJobId: "private-job", resources: [{ name: "Document", url: "https://example.test/public.pdf", type: "pdf", contentReview: { status: "pass" } }] };
  const locked = { ...lesson, _id: id(), title: "Paid video", videoProvider: "cloudinary", videoUrl: "https://example.test/paid.mp4", isPreview: false };
  const text = { ...lesson, _id: id(), title: "Text lesson", videoProvider: "external", videoUrl: "", durationSeconds: 0, isPreview: false };
  const unapproved = { ...lesson, _id: id(), title: "Pending", moderationStatus: "pending" };
  const lessons = [lesson, locked, text, unapproved];
  t.mock.method(User, "find", () => query([instructor]));
  t.mock.method(InstructorProfile, "find", () => query([{ user: instructor._id }]));
  t.mock.method(Course, "findOne", (filter) => query(matches(course, filter) ? course : null));
  t.mock.method(Section, "find", (filter) => query(matches(section, filter) ? [section] : []));
  t.mock.method(Section, "findOne", (filter) => query(matches(section, filter) ? section : null));
  t.mock.method(Lesson, "find", (filter) => query(lessons.filter((item) => matches(item, filter))));
  t.mock.method(Lesson, "findOne", (filter) => query(lessons.find((item) => matches(item, filter)) || null));
  let enrolled = true;
  t.mock.method(Enrollment, "findOne", (filter) => query(enrolled && matches({ student, course: course._id, status: "active" }, filter) ? { student } : null));
  const rows = [];
  t.mock.method(LessonProgress, "find", (filter) => query(rows.filter((row) => matches(row, filter))));
  t.mock.method(LessonProgress, "findOneAndUpdate", (filter, update, options) => {
    let row = rows.find((item) => matches(item, filter));
    if (!row && options.upsert) {
      row = { _id: id(), completed: false, watchedRanges: [], progressRevision: 0, ...update.$setOnInsert };
      rows.push(row);
    }
    if (row && update.$set) Object.assign(row, update.$set);
    return query(row || null);
  });
  const progress = () => getCourseProgress(student, course._id);
  const record = (target, positionSeconds, playedRange, ended = false) => updateLessonProgress(student, course._id, target._id, {
    positionSeconds, mediaDurationSeconds: target.durationSeconds, videoRevision: target.videoRevision, playedRange, ended,
  });
  return { course, section, lesson, locked, unapproved, text, progress, record, rows, disableEnrollment: () => { enrolled = false; } };
}

test("public curriculum exposes metadata only; preview is limited to published, approved, enabled lessons", async (t) => {
  const f = fixture(t);
  const sections = await getPublicCurriculum(f.course._id);
  assert.deepEqual(sections[0].lessons.map((lesson) => lesson.title), [f.lesson.title, f.locked.title, f.text.title]);
  assert.equal(sections[0].lessons[0].isPreview, true);
  assert.equal(sections[0].lessons[1].isPreview, false);
  assert.equal(JSON.stringify(sections).includes("https://"), false);
  const preview = await getPublicLessonPreview(f.course._id, f.section._id, f.lesson._id);
  assert.equal(preview.lesson.videoUrl, f.lesson.videoUrl);
  assert.equal(preview.lesson.resources[0].contentReview, undefined);
  assert.equal(preview.lesson.aiJobId, undefined);
  await assert.rejects(getPublicLessonPreview(f.course._id, f.section._id, f.locked._id), { statusCode: 404 });
  await assert.rejects(getPublicLessonPreview(f.course._id, f.section._id, f.unapproved._id), { statusCode: 404 });
  await assert.rejects(getPublicLessonPreview(f.course._id, id(), f.lesson._id), { statusCode: 404 });
  f.course.status = "draft";
  await assert.rejects(getPublicLessonPreview(f.course._id, f.section._id, f.lesson._id), { statusCode: 404 });
  f.course.status = "published";
  f.course.moderationStatus = "pending";
  await assert.rejects(getPublicCurriculum(f.course._id), { statusCode: 404 });
});

test("YouTube progress counts distinct watched ranges, restores position and excludes text lessons", async (t) => {
  const f = fixture(t);
  assert.equal((await f.progress()).totalLessons, 2);
  for (let start = 0; start < 30; start += 10) await f.record(f.lesson, start + 10, { start, end: start + 10 });
  const skipped = await f.record(f.lesson, 100, { start: 90, end: 100 }, true);
  assert.equal(skipped.watchedPercentage, 40);
  assert.equal(skipped.newlyCompleted, false);
  assert.equal((await f.progress()).continuePositionSeconds, 100);
  await f.record(f.lesson, 10, { start: 0, end: 10 });
  assert.equal((await f.progress()).lessons[0].watchedPercentage, 40);
  for (let start = 30; start < 90; start += 10) await f.record(f.lesson, start + 10, { start, end: start + 10 });
  const done = await f.record(f.lesson, 100, { start: 90, end: 100 }, true);
  assert.equal(done.newlyCompleted, true);
  assert.equal(done.courseProgress.percentage, 50);
  await assert.rejects(f.record(f.text, 0, undefined), { statusCode: 422 });
});

test("video replacement invalidates old progress; concurrent range saves preserve both ranges", async (t) => {
  const f = fixture(t);
  await Promise.all([f.record(f.lesson, 10, { start: 0, end: 10 }), f.record(f.lesson, 70, { start: 60, end: 70 })]);
  assert.equal((await f.progress()).lessons[0].watchedPercentage, 20);
  f.lesson.videoRevision = 1;
  assert.equal((await f.progress()).lessons[0].watchedPercentage, 0);
  await f.record(f.lesson, 10, { start: 0, end: 10 });
  assert.equal((await f.progress()).lessons[0].watchedPercentage, 10);
  assert.equal(progressPercentage(199, 200), 99);
});

test("preview permission alone cannot write progress or access another lesson", async (t) => {
  const f = fixture(t);
  f.disableEnrollment();
  assert.ok(await getPublicLessonPreview(f.course._id, f.section._id, f.lesson._id));
  await assert.rejects(f.record(f.lesson, 10, { start: 0, end: 10 }), { statusCode: 403 });
  await assert.rejects(f.record(f.locked, 10, { start: 0, end: 10 }), { statusCode: 403 });
});

test("completion uses actual coverage and never rounds an incomplete 94.999 percent up to 95", async (t) => {
  const f = fixture(t);
  for (let start = 0; start < 90; start += 10) await f.record(f.lesson, start + 10, { start, end: start + 10 });
  await f.record(f.lesson, 94.999, { start: 90, end: 94.999 });
  const incomplete = await f.record(f.lesson, 100, undefined, true);
  assert.equal(incomplete.newlyCompleted, false);
  const complete = await f.record(f.lesson, 100, { start: 94.999, end: 95 }, true);
  assert.equal(complete.newlyCompleted, true);
});
