// Tự kiểm tra TOTP: node src/utils/totp.selfcheck.mjs
import assert from "node:assert/strict";

process.env.JWT_SECRET ??= "x".repeat(40);
const totp = await import("./totp.js");

// Vector chuẩn RFC 6238 (secret ASCII "12345678901234567890").
const rfcSecret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
assert.equal(totp.totpAt(rfcSecret, Math.floor(59 / 30)), "287082");
assert.equal(totp.totpAt(rfcSecret, Math.floor(1111111109 / 30)), "081804");

const secret = totp.generateTotpSecret();
assert.match(secret, /^[A-Z2-7]{32}$/);
const now = Date.now();
const step = totp.currentStep(now);
assert.equal(totp.verifyTotp(secret, totp.totpAt(secret, step), now), step);
assert.equal(totp.verifyTotp(secret, totp.totpAt(secret, step - 1), now), step - 1);
assert.equal(totp.verifyTotp(secret, totp.totpAt(secret, step - 3), now), null);
assert.equal(totp.verifyTotp(secret, "12345", now), null);
assert.equal(totp.verifyTotp(secret, { $ne: 1 }, now), null);

const stored = totp.encryptSecret(secret);
assert.notEqual(stored, secret);
assert.equal(totp.decryptSecret(stored), secret);
const [iv, tag, data] = stored.split(".");
assert.throws(() => totp.decryptSecret([iv, tag, Buffer.from("tampered").toString("base64")].join(".")));

const codes = totp.generateBackupCodes();
assert.equal(new Set(codes).size, 8);
assert.ok(codes.every((code) => /^[0-9A-F]{5}-[0-9A-F]{5}$/.test(code)));

console.log("totp self-check: OK");
