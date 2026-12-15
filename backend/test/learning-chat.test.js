import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import express from "express";
import mongoose from "mongoose";
import { Course, Enrollment, Lesson, Section, User } from "../src/models/index.js";
import lessonRoutes from "../src/routes/lesson.routes.js";
import { signAccessToken } from "../src/utils/jwt.js";

test("video chat requires an enrolled student, a paid course and an approved lesson", async (t) => {
  const id = () => new mongoose.Types.ObjectId().toString();
  const user = { _id: id(), role: "student", status: "active" };
  const course = { _id: id(), status: "published", price: 150000 };
  const section = { _id: id() };
  const lesson = {
    _id: id(), course: course._id, videoProvider: "cloudinary",
    videoPublicId: "current", aiVideoPublicId: "current", aiJobId: "job-current",
    videoUrl: "https://res.cloudinary.com/sample/video/upload/v1/current.mp4",
  };
  let enrollmentStatus;
  let approved = false;
  let jobVideoUrl = "https://res.cloudinary.com/sample/video/upload/v1/previous.mp4";

  t.mock.property(process, "env", {
    ...process.env, AI_SERVICE_URL: "http://ai.test", AI_SERVICE_API_KEY: "test-service-key",
    JWT_SECRET: "test-only-secret-with-at-least-thirty-two-characters",
  });
  t.mock.method(User, "findById", () => ({ select: () => ({ lean: async () => user }) }));
  t.mock.method(Course, "findById", async () => course);
  t.mock.method(Enrollment, "findOne", (filter) => {
    assert.deepEqual(filter, { student: user._id, course: course._id, status: "active" });
    return { lean: async () => enrollmentStatus === filter.status ? { status: enrollmentStatus } : null };
  });
  t.mock.method(Section, "findOne", async () => section);
  t.mock.method(Lesson, "findOne", (filter) => {
    assert.deepEqual(filter, { _id: lesson._id, course: course._id, section: section._id, moderationStatus: "approved" });
    return { select: async () => approved ? lesson : null };
  });

  const localFetch = globalThis.fetch;
  const upstream = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(options.headers["X-AI-Service-Key"], "test-service-key");
    if (url === "http://ai.test/api/v1/videos/jobs/job-current") {
      return Response.json({
        job_id: "job-current", course_id: course._id, lesson_id: lesson._id, original_url: jobVideoUrl,
      });
    }
    assert.equal(url, "http://ai.test/api/v1/videos/jobs/job-current/chat");
    assert.deepEqual(JSON.parse(options.body), { question: "Bài giảng nói gì?", previous_questions: [] });
    return Response.json({ status: "preparing" }, { status: 202 });
  });

  const app = express();
  app.use(express.json());
  app.use("/courses/:courseId/sections/:sectionId/lessons", lessonRoutes);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  await once(server, "listening");

  const url = `http://127.0.0.1:${server.address().port}/courses/${course._id}/sections/${section._id}/lessons/${lesson._id}/ai/chat`;
  const ask = (token) => localFetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify({ question: " Bài giảng nói gì? ", job_id: "job-from-client" }),
  });
  const token = signAccessToken(user);
  assert.equal((await ask()).status, 401);
  assert.equal((await ask(token)).status, 403);
  for (const status of ["revoked", "refunded"]) {
    enrollmentStatus = status;
    assert.equal((await ask(token)).status, 403);
  }
  enrollmentStatus = "active";
  for (const role of ["instructor", "admin"]) {
    user.role = role;
    assert.equal((await ask(signAccessToken(user))).status, 403);
  }
  user.role = "student";

  course.price = 0;
  const freeResponse = await ask(token);
  assert.equal(freeResponse.status, 403);
  assert.match((await freeResponse.json()).message, /khóa học trả phí/);
  course.price = 150000;
  assert.equal((await ask(token)).status, 404);
  assert.equal(upstream.mock.callCount(), 0);

  approved = true;
  assert.equal((await ask(token)).status, 409);
  assert.equal(upstream.mock.callCount(), 1);
  jobVideoUrl = lesson.videoUrl;
  const response = await ask(token);
  assert.equal(response.status, 202);
  assert.deepEqual(await response.json(), { success: true, data: { status: "preparing" } });
  assert.equal(upstream.mock.callCount(), 3);
});
