import assert from "node:assert/strict";
import { createServer } from "node:net";
import { test } from "node:test";
import { Writable } from "node:stream";
import { v2 as cloudinary } from "cloudinary";
import mongoose from "mongoose";
import { uploadResource } from "../src/controllers/upload.controller.js";
import { Lesson, Section } from "../src/models/index.js";
import ResourceUpload from "../src/models/resource-upload.model.js";
import { reviewResourceContent } from "../src/services/ai-service.service.js";
import { updateLesson } from "../src/services/lesson.service.js";

const buffer = Buffer.from("Tài liệu kiểm thử vô hại.");
const resourceUrl = "https://res.cloudinary.com/example/raw/upload/v1/resources/test.txt";
const contentReview = { status: "pass", reason: "AI đã kiểm tra nội dung tài liệu." };

const startScanner = async (t, verdict, calls) => {
  const payloadOffset = Buffer.byteLength("zINSTREAM\0") + 4;
  const server = createServer((socket) => {
    let request = Buffer.alloc(0);
    socket.on("data", (chunk) => {
      request = Buffer.concat([request, chunk]);
      if (request.length !== payloadOffset + buffer.length + 4) return;
      calls.push("scan");
      assert.deepEqual(request.subarray(payloadOffset, -4), buffer);
      socket.end(`${verdict}\0`);
    });
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  t.mock.property(process, "env", {
    ...process.env,
    CLAMD_HOST: "127.0.0.1", CLAMD_PORT: String(server.address().port), CLAMD_TIMEOUT_MS: "1000",
    AI_SERVICE_URL: "http://ai.test", AI_SERVICE_API_KEY: "test-key",
    CLOUD_NAME: "test", CLOUD_API_KEY: "test", CLOUD_API_SECRET: "test",
  });
};

const runUpload = async () => {
  const response = {
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; return this; },
  };
  await uploadResource({ file: { originalname: "test.txt", buffer } }, response);
  return response;
};

test("file upload scans first, reviews the same bytes, then stores the review for its URL", async (t) => {
  const calls = [];
  await startScanner(t, "stream: OK", calls);
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push("review");
    assert.equal(url, "http://ai.test/api/v1/resources/moderation?file_type=txt");
    assert.deepEqual(options.body, buffer);
    return Response.json(contentReview);
  });
  t.mock.method(cloudinary.uploader, "upload_stream", (options, callback) => {
    calls.push("upload");
    assert.equal(options.overwrite, false);
    return new Writable({
      write(bytes, encoding, done) {
        assert.deepEqual(bytes, buffer);
        done();
        callback(null, { secure_url: resourceUrl, bytes: buffer.length });
      },
    });
  });
  t.mock.method(ResourceUpload, "create", async (record) => {
    calls.push("save");
    assert.deepEqual(record, { url: resourceUrl, contentReview });
  });

  const response = await runUpload();
  assert.equal(response.code, 201);
  assert.deepEqual(response.body.data.contentReview, contentReview);
  assert.deepEqual(calls, ["scan", "review", "upload", "save"]);
});

test("a blocked file or failed scan reaches neither AI nor Cloudinary", async (t) => {
  for (const [verdict, status] of [["stream: Mock.Scan.Alert FOUND", 422], ["stream: mock failure ERROR", 503]]) {
    await t.test(`scanner returns ${status}`, async (testContext) => {
      await startScanner(testContext, verdict, []);
      testContext.mock.method(globalThis, "fetch", () => assert.fail("AI received unscanned bytes"));
      testContext.mock.method(cloudinary.uploader, "upload_stream", () => assert.fail("Cloudinary received unscanned bytes"));
      testContext.mock.method(ResourceUpload, "create", () => assert.fail("Unscanned upload was saved"));
      assert.equal((await runUpload()).code, status);
    });
  }
});

test("unsupported and unavailable automatic reviews leave content for manual review", async (t) => {
  t.mock.property(process, "env", { ...process.env, AI_SERVICE_URL: "http://ai.test", AI_SERVICE_API_KEY: "test-key" });
  const fetchMock = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 503 }));
  t.mock.method(console, "warn", () => {});

  assert.equal((await reviewResourceContent(buffer, "zip")).status, "needs_review");
  assert.equal(fetchMock.mock.callCount(), 0);
  assert.equal((await reviewResourceContent(buffer, "txt")).status, "needs_review");
  assert.equal(fetchMock.mock.callCount(), 1);
});

test("saving a lesson derives each review from the exact stored URL and ignores client verdicts", async (t) => {
  const id = () => new mongoose.Types.ObjectId();
  const course = { _id: id(), status: "draft" };
  const section = { _id: id() };
  const externalUrl = "https://example.test/file.txt";
  const lesson = Lesson.hydrate({ _id: id(), course: course._id, section: section._id, title: "Bài học", order: 0 });

  t.mock.method(Section, "findOne", async () => section);
  t.mock.method(Lesson, "findOne", async () => lesson);
  t.mock.method(lesson, "save", async () => lesson);
  t.mock.method(ResourceUpload, "find", (query) => {
    assert.deepEqual(query.url.$in, [resourceUrl, externalUrl]);
    return { select: () => ({ lean: async () => [{ url: resourceUrl, contentReview }] }) };
  });
  await updateLesson(course, section._id, lesson._id, {
    resources: [
      { name: "Đã tải", type: "txt", url: resourceUrl, contentReview: { status: "flagged", reason: "Giả lập" } },
      { name: "Link ngoài", type: "txt", url: externalUrl, contentReview },
    ],
  });
  assert.deepEqual(lesson.resources[0].contentReview.toObject(), contentReview);
  assert.equal(lesson.resources[1].contentReview, undefined);
});
