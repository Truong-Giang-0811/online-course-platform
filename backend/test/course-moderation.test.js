import assert from "node:assert/strict";
import { test } from "node:test";
import mongoose from "mongoose";
import { Category, Course, InstructorProfile, Lesson, Section, User } from "../src/models/index.js";
import { reviewLessonModeration, runCourseModeration } from "../src/services/course-moderation.service.js";
import { publishCourse } from "../src/services/course.service.js";
import { getLessonById, listLessons, updateLesson } from "../src/services/lesson.service.js";

const id = () => new mongoose.Types.ObjectId();
const admin = { role: "admin" };

function query(getResult) {
  return {
    select() { return this; },
    sort() { return this; },
    limit() { return this; },
    lean: async () => getResult(),
    then(resolve, reject) { return this.lean().then(resolve, reject); },
  };
}

function mockCourse(t, lessonFields) {
  const course = { _id: id(), status: "pending", moderationStatus: "pending" };
  const lessons = lessonFields.map((fields, index) => ({
    _id: id(), course: course._id, title: `Bài ${index + 1}`, moderationStatus: "pending", updatedAt: new Date(), ...fields,
  }));
  t.mock.method(Course, "find", () => query(() => course.status === "pending" ? [course] : []));
  t.mock.method(Course, "updateOne", async (_filter, update) => Object.assign(course, update.$set));
  t.mock.method(Lesson, "find", (filter) => query(() => filter.moderationStatus.$ne === "approved"
    ? lessons.filter((lesson) => lesson.moderationStatus !== "approved")
    : lessons.filter((lesson) => lesson.moderationStatus === "pending" && !(lesson.moderationCheckAfter > new Date()))
      .map((lesson) => ({ ...lesson }))));
  t.mock.method(Lesson, "exists", async () => lessons.some((lesson) => lesson.moderationStatus === "approved"));
  t.mock.method(Lesson, "updateOne", async (filter, update) => {
    const lesson = lessons.find((item) => item._id === filter._id);
    if (Number(lesson.moderationCheckAfter ?? null) !== Number(filter.moderationCheckAfter ?? null)) return { modifiedCount: 0 };
    Object.assign(lesson, update.$set);
    return { modifiedCount: 1 };
  });
  t.mock.method(Lesson, "findOneAndUpdate", async (filter, update) => {
    const lesson = lessons.find((item) => item._id === filter._id && item.moderationStatus === "needs_review");
    return lesson && Object.assign(lesson, update.$set);
  });
  return { course, lessons };
}

test("agent passes a video but publication waits for flagged and unsupported lessons", async (t) => {
  t.mock.property(process, "env", { ...process.env, AI_SERVICE_URL: "https://ai.example.test", AI_SERVICE_API_KEY: "test-key" });
  const video = (jobId) => ({
    videoProvider: "cloudinary", videoUrl: `https://video.example.test/${jobId}`,
    videoPublicId: jobId, aiVideoPublicId: jobId, aiJobId: jobId,
  });
  const { course, lessons } = mockCourse(t, [video("pass"), video("flagged"), { content: "Nội dung văn bản" }]);
  let waiting = true;
  t.mock.method(globalThis, "fetch", async (url) => {
    const [, jobId, action] = url.match(/\/jobs\/([^/]+)(?:\/(.+))?$/);
    const lesson = lessons.find((item) => item.aiJobId === jobId);
    if (action === "moderation") return Response.json({ job_id: jobId, status: jobId });
    return Response.json({
      job_id: jobId, course_id: String(course._id), lesson_id: String(lesson._id), original_url: lesson.videoUrl,
      status: "extraction_completed", moderation_status: waiting && jobId === "pass" ? "processing" : "completed",
    });
  });

  await runCourseModeration();
  assert.equal(lessons[0].moderationStatus, "pending");
  assert.deepEqual(lessons.slice(1).map((lesson) => lesson.moderationStatus), ["needs_review", "needs_review"]);
  assert.equal(course.moderationStatus, "needs_review");

  waiting = false;
  lessons[0].moderationCheckAfter = new Date(0);
  await runCourseModeration();
  assert.equal(lessons[0].moderationStatus, "approved");
  assert.equal(lessons[0].moderationSource, "ai");

  for (const lesson of lessons.slice(1)) {
    assert.equal(course.status, "pending");
    await reviewLessonModeration(course, lesson, { decision: "approved", revision: lesson.updatedAt.toISOString() }, admin);
  }
  assert.equal(course.status, "published");
  assert.equal(course.moderationStatus, "approved");
  assert.ok(course.publishedAt instanceof Date);
});

test("submitting a draft returns pending without waiting for AI or setting a publication date", async (t) => {
  const course = { _id: id(), instructor: id(), category: id(), status: "draft", title: "Khóa học", description: "Giới thiệu", price: 0 };
  t.mock.method(User, "findOne", () => query(() => ({ _id: course.instructor })));
  t.mock.method(InstructorProfile, "exists", async () => true);
  t.mock.method(Category, "findOne", () => query(() => ({ _id: course.category })));
  t.mock.method(Section, "find", () => query(() => [{ _id: id() }]));
  t.mock.method(Lesson, "countDocuments", async () => 1);
  t.mock.method(Course, "findOneAndUpdate", async (filter, update) => {
    assert.equal(filter.status, "draft");
    return { ...course, ...update.$set };
  });
  t.mock.method(globalThis, "fetch", async () => assert.fail("AI runs separately from submission"));
  const submitted = await publishCourse(course, { role: "instructor", id: String(course.instructor) });
  assert.equal(submitted.status, "pending");
  assert.equal(submitted.publishedAt, null);
});

test("only an admin can reject a reviewed lesson and return the course with a reason", async (t) => {
  const { course, lessons: [lesson] } = mockCourse(t, [{ moderationStatus: "needs_review" }]);
  const decision = { decision: "rejected", reason: "Cần thay tài liệu.", revision: lesson.updatedAt.toISOString() };
  await assert.rejects(reviewLessonModeration(course, lesson, decision, { role: "instructor" }), { statusCode: 403 });
  await assert.rejects(reviewLessonModeration(course, lesson, { ...decision, revision: "stale" }, admin), { statusCode: 409 });
  await reviewLessonModeration(course, lesson, decision, admin);
  assert.equal(course.status, "rejected");
  assert.match(course.rejectionReason, /Cần thay tài liệu/u);
  assert.equal(lesson.moderationStatus, "rejected");
});

test("student list and direct lesson reads require persisted approval", async (t) => {
  const course = { _id: id(), status: "published" };
  const section = { _id: id() };
  const pending = { _id: id(), moderationStatus: "pending", videoUrl: "https://video.example.test/pending" };
  const approved = { _id: id(), moderationStatus: "approved" };
  t.mock.method(Section, "findOne", async () => section);
  t.mock.method(Lesson, "find", (filter) => query(() => [pending, approved].filter((lesson) => !filter.moderationStatus || lesson.moderationStatus === filter.moderationStatus)));
  t.mock.method(Lesson, "findOne", (filter) => query(() => [pending, approved].find((lesson) => lesson._id === filter._id && (!filter.moderationStatus || lesson.moderationStatus === filter.moderationStatus))));

  const student = { role: "student" };
  assert.deepEqual(await listLessons(course, section._id, student), [approved]);
  await assert.rejects(getLessonById(course, section._id, pending._id, student), { statusCode: 404 });
  assert.equal(await getLessonById(course, section._id, pending._id, admin), pending);
});

test("editing approved content returns it to the moderation queue", async (t) => {
  const course = { _id: id(), status: "draft" };
  const section = { _id: id() };
  const lesson = Lesson.hydrate({
    _id: id(), section: section._id, course: course._id, title: "Đã duyệt", moderationStatus: "approved",
    aiJobId: "old-job", aiVideoPublicId: "old-video", videoProvider: "cloudinary", videoPublicId: "old-video", order: 0,
  });
  t.mock.method(Section, "findOne", async () => section);
  t.mock.method(Lesson, "findOne", async () => lesson);
  t.mock.method(lesson, "save", async () => lesson);
  await updateLesson(course, section._id, lesson._id, { videoUrl: "https://video.example.test/new" });
  assert.equal(lesson.moderationStatus, "pending");
  assert.equal(lesson.aiJobId, "");
});
