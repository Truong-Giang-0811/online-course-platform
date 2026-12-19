import assert from "node:assert/strict";
import { test } from "node:test";
import mongoose from "mongoose";
import Order from "../src/models/order.model.js";
import Payment from "../src/models/payment.model.js";
import Enrollment from "../src/models/enrollment.model.js";
import { getPayOSClient } from "../src/integrations/payos/payos.client.js";
import { cancelPendingOrder, createPaymentLinkForOrder, getPaymentStatusForOrder, handlePayOSWebhook } from "../src/services/payment.service.js";

const id = () => String(new mongoose.Types.ObjectId());
const query = (result) => ({
  select() { return this; },
  sort() { return this; },
  lean: async () => structuredClone(result),
  then(resolve, reject) { return this.lean().then(resolve, reject); },
});

const matches = (record, filter) => Object.entries(filter).every(([key, value]) => {
  if (key === "$or") return value.some((alternative) => matches(record, alternative));
  if (value && typeof value === "object" && !(value instanceof Date)) {
    if ("$ne" in value) return record[key] !== value.$ne;
    if ("$lte" in value) return record[key] <= value.$lte;
    if ("$in" in value) return value.$in.includes(record[key]);
  }
  return value === null ? record[key] == null : record[key] === value;
});

function mockStore(t, items, model) {
  const find = (filter) => items.find((item) => matches(item, filter));
  t.mock.method(model, "findOne", (filter) => query(find(filter) || null));
  t.mock.method(model, "findById", (value) => query(find({ _id: String(value) }) || null));
  t.mock.method(model, "find", (filter) => query(items.filter((item) => matches(item, filter)).reverse()));
  t.mock.method(model, "exists", async (filter) => Boolean(find(filter)));
  t.mock.method(model, "countDocuments", async (filter) => items.filter((item) => matches(item, filter)).length);
  t.mock.method(model, "create", async (data) => {
    const item = { _id: id(), createdAt: new Date(), updatedAt: new Date(), ...data };
    items.push(item);
    return structuredClone(item);
  });
  t.mock.method(model, "findOneAndUpdate", (filter, update) => {
    const item = find(filter);
    if (item) Object.assign(item, update.$set);
    return query(item || null);
  });
  t.mock.method(model, "updateOne", async (filter, update) => {
    const item = find(filter);
    if (item) Object.assign(item, update.$set);
    return { matchedCount: item ? 1 : 0 };
  });
}

function fixture(t) {
  t.mock.property(process, "env", {
    ...process.env, PAYOS_CLIENT_ID: "test", PAYOS_API_KEY: "test", PAYOS_CHECKSUM_KEY: "test",
    PAYOS_RETURN_URL: "http://localhost:5173/payment/success", PAYOS_CANCEL_URL: "http://localhost:5173/payment/cancel",
  });
  const order = { _id: id(), user: id(), items: [{ course: id(), courseTitle: "Course", price: 200000 }], totalAmount: 200000, currency: "VND", status: "pending" };
  const payments = [];
  const enrollments = [];
  mockStore(t, [order], Order);
  mockStore(t, payments, Payment);
  mockStore(t, enrollments, Enrollment);
  const links = new Map();
  const sdk = getPayOSClient().paymentRequests;
  const create = t.mock.method(sdk, "create", async (data) => {
    assert.equal(links.has(data.orderCode), false, "a PayOS orderCode must be unique");
    const paymentLinkId = id();
    assert.equal(new URL(data.returnUrl).searchParams.get("orderId"), order._id);
    assert.equal(new URL(data.cancelUrl).searchParams.get("paymentResult"), "cancel");
    links.set(data.orderCode, { id: paymentLinkId, orderCode: data.orderCode, amount: data.amount,
      amountPaid: 0, amountRemaining: data.amount, status: "PENDING", transactions: [] });
    return { orderCode: data.orderCode, amount: data.amount, status: "PENDING", paymentLinkId, checkoutUrl: `https://pay.payos.vn/web/${paymentLinkId}` };
  });
  const get = t.mock.method(sdk, "get", async (code) => {
    if (!links.has(code)) throw Object.assign(new Error("Missing payment"), { status: 404 });
    return structuredClone(links.get(code));
  });
  const cancel = t.mock.method(sdk, "cancel", async (code) => {
    const link = links.get(code);
    assert.equal(link.status, "PENDING");
    link.status = "CANCELLED";
    return structuredClone(link);
  });
  const checkout = () => createPaymentLinkForOrder(order._id, order.user);
  const status = () => getPaymentStatusForOrder(order._id, order.user);
  const setPaid = (code) => {
    const link = links.get(code);
    Object.assign(link, { status: "PAID", amountPaid: link.amount, amountRemaining: 0, transactions: [{ reference: `ref-${code}`, amount: link.amount }] });
    return { code: "00", orderCode: code, amount: link.amount, paymentLinkId: link.id, reference: `ref-${code}` };
  };
  return { order, payments, enrollments, links, sdk, create, get, cancel, checkout, status, setPaid };
}

test("reuses an active link and replaces an expired link on the same order", async (t) => {
  const f = fixture(t);
  const first = await f.checkout();
  assert.equal((await f.checkout()).orderCode, first.orderCode);
  assert.equal(f.create.mock.callCount(), 1);
  f.payments[0].expiresAt = new Date(Date.now() - 1000);
  const second = await f.checkout();
  assert.notEqual(second.orderCode, first.orderCode);
  assert.equal(second.orderId, first.orderId);
  assert.equal(f.payments[0].status, "expired");
  assert.equal(f.links.get(first.orderCode).status, "CANCELLED");
  assert.equal(f.payments[1].status, "pending");
});

test("reconciles a paid link before retrying and handles duplicate webhooks once", async (t) => {
  const f = fixture(t);
  const first = await f.checkout();
  const webhook = f.setPaid(first.orderCode);
  assert.equal((await f.checkout()).status, "paid");
  assert.equal(f.order.status, "paid");
  assert.equal(f.enrollments.length, 1);
  assert.equal((await handlePayOSWebhook(webhook)).duplicate, true);
  assert.equal(f.enrollments.length, 1);
  assert.equal(f.create.mock.callCount(), 1);
});

test("status polling can confirm payment even if the webhook is delayed", async (t) => {
  const f = fixture(t);
  const first = await f.checkout();
  f.setPaid(first.orderCode);
  const { order, payment } = await f.status();
  assert.equal(order.status, "paid");
  assert.equal(payment.status, "paid");
  assert.equal(f.enrollments.length, 1);
});

test("a verified webhook alone marks the order paid and grants enrollment", async (t) => {
  const f = fixture(t);
  const first = await f.checkout();
  const webhook = f.setPaid(first.orderCode);
  assert.equal((await handlePayOSWebhook(webhook)).duplicate, false);
  assert.equal((await handlePayOSWebhook(webhook)).duplicate, true);
  assert.equal(f.order.status, "paid");
  assert.equal(f.enrollments.length, 1);
});

test("cancels the provider link before cancelling the local order", async (t) => {
  const f = fixture(t);
  const first = await f.checkout();
  await cancelPendingOrder(f.order._id, f.order.user);
  assert.equal(f.links.get(first.orderCode).status, "CANCELLED");
  assert.equal(f.payments[0].status, "cancelled");
  assert.equal(f.order.status, "cancelled");
  await assert.rejects(f.checkout(), { statusCode: 409 });
});

test("cancellation discovers payment and preserves the purchased enrollment", async (t) => {
  const f = fixture(t);
  const first = await f.checkout();
  f.setPaid(first.orderCode);
  await assert.rejects(cancelPendingOrder(f.order._id, f.order.user), { statusCode: 409 });
  assert.equal(f.order.status, "paid");
  assert.equal(f.enrollments.length, 1);
  assert.equal(f.cancel.mock.callCount(), 0);
});

test("does not issue a replacement or cancel while the provider status is unavailable", async (t) => {
  const f = fixture(t);
  await f.checkout();
  f.get.mock.mockImplementation(async () => { throw new Error("Network error"); });
  await assert.rejects(f.checkout(), { statusCode: 502 });
  await assert.rejects(cancelPendingOrder(f.order._id, f.order.user), { statusCode: 502 });
  assert.equal(f.create.mock.callCount(), 1);
  assert.equal(f.order.status, "pending");
  assert.equal(f.payments[0].status, "pending");
});

test("does not replace partial payments", async (t) => {
  const f = fixture(t);
  const first = await f.checkout();
  Object.assign(f.links.get(first.orderCode), { status: "UNDERPAID", amountPaid: 100000, amountRemaining: 100000 });
  await assert.rejects(f.checkout(), { statusCode: 409 });
  await assert.rejects(cancelPendingOrder(f.order._id, f.order.user), { statusCode: 409 });
  assert.equal(f.create.mock.callCount(), 1);
  assert.equal(f.order.status, "pending");
  const result = await handlePayOSWebhook({ code: "00", orderCode: first.orderCode,
    amount: 100000, paymentLinkId: first.paymentLinkId, reference: "partial-transfer" });
  assert.equal(result.processed, false);
  assert.equal(f.enrollments.length, 0);
});

test("rejects mismatched provider link details", async (t) => {
  const f = fixture(t);
  const first = await f.checkout();
  f.links.get(first.orderCode).amount = 1;
  await assert.rejects(f.checkout(), { statusCode: 502 });
  assert.equal(f.create.mock.callCount(), 1);
  assert.equal(f.enrollments.length, 0);
});

test("concurrent checkout requests create only one payment link", async (t) => {
  const f = fixture(t);
  const results = await Promise.allSettled([f.checkout(), f.checkout()]);
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  assert.equal(f.create.mock.callCount(), 1);
  assert.equal(f.payments.length, 1);
});

test("blocks checkout for a course already acquired after order creation", async (t) => {
  const f = fixture(t);
  const first = await f.checkout();
  f.enrollments.push({ _id: id(), student: f.order.user, course: f.order.items[0].course, status: "active" });
  await assert.rejects(f.checkout(), { statusCode: 409 });
  assert.equal(f.links.get(first.orderCode).status, "CANCELLED");
  assert.equal(f.create.mock.callCount(), 1);
});

test("a failed creation response is retried with the same provider orderCode", async (t) => {
  const f = fixture(t);
  f.create.mock.mockImplementation(async () => { throw new Error("Timeout"); });
  await assert.rejects(f.checkout(), { statusCode: 502 });
  const code = f.payments[0].orderCode;
  // Restore the mock implementation before retrying (no real PayOS call).
  f.create.mock.mockImplementation(async (data) => {
    assert.equal(data.orderCode, code);
    const paymentLinkId = id();
    f.links.set(code, { id: paymentLinkId, orderCode: code, amount: data.amount, amountPaid: 0, status: "PENDING" });
    return { orderCode: code, amount: data.amount, status: "PENDING", paymentLinkId, checkoutUrl: `https://pay.payos.vn/web/${paymentLinkId}` };
  });
  assert.equal((await f.checkout()).orderCode, code);
  assert.equal(f.payments.length, 1);
});
