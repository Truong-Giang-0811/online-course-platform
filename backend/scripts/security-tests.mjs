// Bộ kiểm thử bảo mật — chạy để lấy minh chứng cho 10 mục tiêu trong slide.
//   cd backend
//   node scripts/security-tests.mjs                 # các test an toàn (không khóa IP, không tạo dữ liệu)
//   node scripts/security-tests.mjs --rate-limit    # thêm test giới hạn tần suất (IP của bạn bị khóa đăng nhập vài phút)
// Cần: backend chạy ở 127.0.0.1:5001, preview + Cloudflare Tunnel chạy cho tên miền.
import { execSync } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import tls from "node:tls";
import dotenv from "dotenv";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { ensureMongoDns } from "../src/libs/db.js";
import { getPasswordError } from "../src/utils/password.js";
import { signAccessToken } from "../src/utils/jwt.js";
import { totpAt } from "../src/utils/totp.js";

const BACKEND_DIR = new URL("..", import.meta.url);
dotenv.config({ path: new URL(".env", BACKEND_DIR), quiet: true });

const LOCAL = process.env.SECURITY_TEST_LOCAL || "http://127.0.0.1:5001";
const DOMAIN = process.env.SECURITY_TEST_URL || "https://khoahoc.vutruonggiang08.id.vn";
const HOST = new URL(DOMAIN).hostname;
const WITH_RATE_LIMIT = process.argv.includes("--rate-limit");

const results = [];
const record = (id, goal, name, status, detail) => {
  results.push({ id, goal, name, status, detail });
  const icon = { PASS: "✅ PASS", FAIL: "❌ FAIL", SKIP: "⏭️  SKIP" }[status];
  console.log(`${icon}  [${id}] ${name}\n          → ${detail}`);
};
const test = async (id, goal, name, fn) => {
  try {
    const out = await fn();
    if (out?.skip) record(id, goal, name, "SKIP", out.skip);
    else record(id, goal, name, out.ok ? "PASS" : "FAIL", out.detail);
  } catch (error) {
    record(id, goal, name, "FAIL", `Lỗi: ${error.message}`);
  }
};

const req = (base, path, { method = "GET", body, token, raw, redirect = "manual" } = {}) =>
  fetch(base + path, {
    method,
    redirect,
    headers: {
      ...(body !== undefined || raw !== undefined ? { "content-type": "application/json" } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });
const json = async (res) => res.json().catch(() => ({}));
const section = (title) => console.log(`\n━━━ ${title} ━━━`);

// Lấy một user thật theo vai trò để ký token hợp lệ (không cần mật khẩu, không tạo tài khoản).
await ensureMongoDns();
const conn = await mongoose.createConnection(process.env.MONGODB_CONNECTIONSTRING).asPromise();
const users = conn.collection("users");
const userByRole = (role) => users.findOne({ role, status: "active" }, { projection: { role: 1 } });
const [student, instructor, admin] = await Promise.all(["student", "instructor", "admin"].map(userByRole));
const tokenFor = (user) => (user ? signAccessToken(user) : null);

console.log(`Bộ kiểm thử bảo mật — ${new Date().toLocaleString("vi-VN")}`);
console.log(`Backend: ${LOCAL}   |   Tên miền: ${DOMAIN}`);

// ─────────────────────────────────────────────────────────────
section("Mục 3 — Cập nhật thư viện");
await test("TC-03", 3, "Thư viện dùng khi chạy thật không còn lỗ hổng (npm audit --omit=dev)", async () => {
  let report;
  try {
    report = execSync("npm audit --omit=dev --json", { cwd: BACKEND_DIR, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch (error) {
    report = error.stdout; // npm audit trả mã lỗi khi có lỗ hổng
  }
  const v = JSON.parse(report).metadata.vulnerabilities;
  const total = v.low + v.moderate + v.high + v.critical;
  return { ok: total === 0, detail: `critical=${v.critical}, high=${v.high}, moderate=${v.moderate}, low=${v.low}` };
});

// ─────────────────────────────────────────────────────────────
section("Mục 4 — HTTPS");
await test("TC-04a", 4, "Chứng chỉ TLS hợp lệ, dùng TLS ≥ 1.2", () =>
  new Promise((resolve, reject) => {
    const socket = tls.connect(443, HOST, { servername: HOST }, () => {
      const cert = socket.getPeerCertificate();
      const proto = socket.getProtocol();
      socket.end();
      resolve({
        ok: socket.authorized && ["TLSv1.2", "TLSv1.3"].includes(proto),
        detail: `${proto}, cấp bởi ${cert.issuer?.O} (${cert.issuer?.CN}), hết hạn ${new Date(cert.valid_to).toLocaleDateString("vi-VN")}, hợp lệ=${socket.authorized}`,
      });
    });
    socket.on("error", reject);
  })
);
await test("TC-04b", 4, "Truy cập http:// được chuyển sang https://", async () => {
  const res = await fetch(`http://${HOST}/`, { redirect: "manual" });
  const location = res.headers.get("location") || "";
  return {
    ok: [301, 302, 307, 308].includes(res.status) && location.startsWith("https://"),
    detail: `HTTP ${res.status}${location ? ` → ${location}` : " (chưa chuyển hướng: bật Always Use HTTPS trên Cloudflare)"}`,
  };
});
await test("TC-04c", 4, "Có header HSTS (bắt trình duyệt luôn dùng HTTPS)", async () => {
  const hsts = (await req(DOMAIN, "/api/health")).headers.get("strict-transport-security");
  return { ok: Boolean(hsts), detail: hsts || "không có header" };
});

// ─────────────────────────────────────────────────────────────
section("Mục 5 — Bảo vệ tài khoản");
await test("TC-05a", 5, "Đăng ký với mật khẩu yếu bị từ chối", async () => {
  const res = await req(LOCAL, "/api/auth/register", {
    method: "POST",
    body: { fullName: "Security Test", email: "security-test@example.invalid", password: "password123" },
  });
  const data = await json(res);
  return { ok: res.status === 400, detail: `HTTP ${res.status}: ${data.message}` };
});
await test("TC-05b", 5, "Quy tắc mật khẩu mạnh (≥12 ký tự, hoa, thường, số, ký tự đặc biệt)", () => {
  const cases = { "abc12345": false, "alllowercase1!": false, "NoDigitsHere!!": false, "NoSpecial12345": false, "Str0ng!Passw0rd": true };
  const wrong = Object.entries(cases).filter(([p, ok]) => !getPasswordError(p) !== ok);
  return { ok: wrong.length === 0, detail: wrong.length ? `sai ở: ${wrong.map(([p]) => p).join(", ")}` : `${Object.keys(cases).length}/${Object.keys(cases).length} trường hợp đúng` };
});
await test("TC-05c", 5, "Mật khẩu trong database được băm bằng bcrypt (không lưu dạng gốc)", async () => {
  const all = await users.find({}, { projection: { passwordHash: 1 } }).toArray();
  const hashed = all.filter((u) => /^\$2[aby]\$\d{2}\$/.test(u.passwordHash || "")).length;
  return { ok: all.length > 0 && hashed === all.length, detail: `${hashed}/${all.length} tài khoản dùng bcrypt` };
});

await test("TC-05d", 5, "Đăng nhập không có CAPTCHA (Cloudflare Turnstile) bị từ chối", async () => {
  if (!process.env.TURNSTILE_SECRET_KEY) return { skip: "chưa đặt TURNSTILE_SECRET_KEY trong .env" };
  const res = await req(LOCAL, "/api/auth/login", { method: "POST", body: { email: "nobody@example.invalid", password: "Wrong-Passw0rd!" } });
  const data = await json(res);
  return { ok: res.status === 400 && /CAPTCHA/i.test(data.message), detail: `HTTP ${res.status}: ${data.message}` };
});
await test("TC-05e", 5, "Quên mật khẩu không tiết lộ email có tồn tại hay không", async () => {
  if (process.env.TURNSTILE_SECRET_KEY) return { skip: "đang bật CAPTCHA — kiểm tra thủ công trên trang /forgot-password" };
  const res = await req(LOCAL, "/api/auth/forgot-password", { method: "POST", body: { email: "khong-ton-tai@example.invalid" } });
  const data = await json(res);
  return { ok: res.status === 200 && /Nếu email hợp lệ/.test(data.message), detail: `HTTP ${res.status}: ${data.message}` };
});
await test("TC-05f", 5, "Mã 2FA (TOTP) đúng chuẩn RFC 6238 — tương thích Google Authenticator", () => {
  const code = totpAt("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", Math.floor(59 / 30));
  return { ok: code === "287082", detail: `vector chuẩn RFC tại T=59s → ${code} (mong đợi 287082)` };
});
await test("TC-05g", 5, "Token bước 2FA (chưa nhập mã) không dùng được để gọi API", async () => {
  if (!admin) return { skip: "không có tài khoản admin trong database" };
  const pending = jwt.sign({ sub: String(admin._id), typ: "2fa" }, process.env.JWT_SECRET, {
    expiresIn: "5m", issuer: "online-course-api", audience: "online-course-2fa",
  });
  const res = await req(LOCAL, "/api/auth/me", { token: pending });
  return { ok: res.status === 401, detail: `GET /api/auth/me với token 2FA: HTTP ${res.status}` };
});
await test("TC-05h", 5, "Secret 2FA trong database được mã hóa (AES-256-GCM)", async () => {
  const withSecret = await users.find({ twoFactorSecret: { $exists: true } }, { projection: { twoFactorSecret: 1 } }).toArray();
  if (!withSecret.length) return { skip: "chưa có tài khoản nào bật 2FA" };
  const plain = withSecret.filter((u) => /^[A-Z2-7]{16,}$/.test(u.twoFactorSecret)).length;
  return { ok: plain === 0, detail: `${withSecret.length - plain}/${withSecret.length} secret được mã hóa` };
});
await test("TC-05i", 5, "Token Google giả mạo bị từ chối", async () => {
  const res = await req(LOCAL, "/api/auth/google", { method: "POST", body: { credential: "eyJhbGciOiJSUzI1NiJ9.eyJlbWFpbCI6ImFkbWluQGV4YW1wbGUuY29tIn0.gia-mao" } });
  if (res.status === 503) return { skip: "chưa đặt GOOGLE_CLIENT_ID trong .env" };
  const data = await json(res);
  return { ok: res.status === 401, detail: `HTTP ${res.status}: ${data.message}` };
});

// ─────────────────────────────────────────────────────────────
section("Mục 6 — Lọc request / WAF");
await test("TC-06a", 6, "Chặn NoSQL Injection khi đăng nhập ({\"$ne\": null})", async () => {
  const res = await req(LOCAL, "/api/auth/login", { method: "POST", body: { email: { $ne: null }, password: { $ne: null } } });
  const data = await json(res);
  return { ok: res.status === 400, detail: `HTTP ${res.status}: ${data.message}` };
});
await test("TC-06b", 6, "Chặn toán tử MongoDB lồng sâu trong body ({a:[{b:{$gt:\"\"}}]})", async () => {
  const res = await req(LOCAL, "/api/auth/login", { method: "POST", body: { a: [{ b: { $gt: "" } }] } });
  const data = await json(res);
  return { ok: res.status === 400, detail: `HTTP ${res.status}: ${data.message}` };
});
await test("TC-06c", 6, "Có Content-Security-Policy và X-Content-Type-Options (chống XSS)", async () => {
  const h = (await req(DOMAIN, "/api/health")).headers;
  const csp = h.get("content-security-policy");
  return { ok: Boolean(csp) && h.get("x-content-type-options") === "nosniff", detail: csp ? `CSP: ${csp.slice(0, 60)}...` : "thiếu CSP" };
});
await test("TC-06d", 6, "Không lộ công nghệ máy chủ (không có X-Powered-By)", async () => {
  const p = (await req(DOMAIN, "/api/health")).headers.get("x-powered-by");
  return { ok: !p, detail: p ? `X-Powered-By: ${p}` : "đã ẩn" };
});
await test("TC-06e", 6, "Cloudflare WAF chặn request dò quét file nhạy cảm (/.env)", async () => {
  const res = await req(DOMAIN, "/.env");
  return { ok: res.status === 403, detail: `HTTP ${res.status}${res.status === 403 ? " (bị Cloudflare chặn)" : " (chưa có luật WAF chặn /.env)"}` };
});

// ─────────────────────────────────────────────────────────────
section("Mục 7 — Chống DDoS / giới hạn tần suất");
await test("TC-07a", 7, "Đi qua Cloudflare (CDN + chống DDoS)", async () => {
  const h = (await req(DOMAIN, "/api/health")).headers;
  return { ok: h.get("server") === "cloudflare" && Boolean(h.get("cf-ray")), detail: `server=${h.get("server")}, cf-ray=${h.get("cf-ray")}` };
});
await test("TC-07b", 7, "API có giới hạn tần suất (300 request/phút/IP)", async () => {
  const policy = (await req(DOMAIN, "/api/health")).headers.get("ratelimit-policy");
  return { ok: Boolean(policy), detail: policy || "không có header ratelimit-policy" };
});
await test("TC-07c", 7, "Cloudflare chặn đăng nhập dồn dập (luật rate limit 5 lần/10 giây)", async () => {
  if (!WITH_RATE_LIMIT) return { skip: "chạy với --rate-limit để thực hiện (IP bị khóa đăng nhập vài phút)" };
  const codes = [];
  for (let i = 0; i < 8; i++) codes.push((await req(DOMAIN, "/api/auth/login", { method: "POST", body: {} })).status);
  return { ok: codes.includes(429), detail: `mã trả về: ${codes.join(" ")}` };
});
await test("TC-07d", 7, "Backend khóa sau 10 lần đăng nhập sai / 15 phút", async () => {
  if (!WITH_RATE_LIMIT) return { skip: "chạy với --rate-limit để thực hiện (127.0.0.1 bị khóa đăng nhập 15 phút)" };
  const codes = [];
  for (let i = 0; i < 12; i++) {
    codes.push((await req(LOCAL, "/api/auth/login", { method: "POST", body: { email: "nobody@example.invalid", password: "Wrong-Passw0rd!" } })).status);
  }
  return { ok: codes.at(-1) === 429, detail: `mã trả về: ${codes.join(" ")}` };
});

// ─────────────────────────────────────────────────────────────
section("Mục 8 — Xác thực và phân quyền");
await test("TC-08a", 8, "Không có token → 401", async () => {
  const res = await req(LOCAL, "/api/auth/me");
  return { ok: res.status === 401, detail: `HTTP ${res.status}` };
});
await test("TC-08b", 8, "Token bị sửa (chữ ký sai) → 401", async () => {
  const forged = jwt.sign({ sub: String(admin?._id), role: "admin", typ: "access" }, "khoa-bi-mat-gia-mao-cua-ke-tan-cong-123456", {
    issuer: "online-course-api",
    audience: "online-course-client",
  });
  const res = await req(LOCAL, "/api/orders", { token: forged });
  return { ok: res.status === 401, detail: `token tự ký vai trò admin bằng khóa giả: HTTP ${res.status}` };
});
for (const [id, who, user, expected] of [
  ["TC-08c", "Học sinh", student, 403],
  ["TC-08d", "Giảng viên", instructor, 403],
  ["TC-08e", "Admin", admin, 200],
]) {
  await test(id, 8, `${who} gọi API chỉ dành cho admin (GET /api/orders) → ${expected}`, async () => {
    if (!user) return { skip: `không có tài khoản ${who.toLowerCase()} trong database` };
    const res = await req(LOCAL, "/api/orders", { token: tokenFor(user) });
    return { ok: res.status === expected, detail: `HTTP ${res.status}` };
  });
}
await test("TC-08f", 8, "Refresh token dùng lại → bị từ chối và thu hồi cả phiên", async () => {
  const email = process.env.SEED_ADMIN_EMAIL;
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!email || !password) return { skip: "thiếu SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD trong .env" };
  const login = await json(await req(LOCAL, "/api/auth/login", { method: "POST", body: { email, password } }));
  const first = login.data?.refreshToken;
  if (!first) return { skip: `không đăng nhập được bằng tài khoản seed admin (${login.message})` };
  const rotated = await json(await req(LOCAL, "/api/auth/refresh", { method: "POST", body: { refreshToken: first } }));
  const reuse = await req(LOCAL, "/api/auth/refresh", { method: "POST", body: { refreshToken: first } });
  const afterRevoke = await req(LOCAL, "/api/auth/refresh", { method: "POST", body: { refreshToken: rotated.data?.refreshToken } });
  return {
    ok: reuse.status === 401 && afterRevoke.status === 401,
    detail: `dùng lại token cũ: HTTP ${reuse.status}; token mới sau khi bị thu hồi cả phiên: HTTP ${afterRevoke.status}`,
  };
});

// ─────────────────────────────────────────────────────────────
section("Mục 9 — Sao lưu");
await test("TC-09a", 9, "Có bản sao lưu trong vòng 26 giờ qua", () => {
  const dir = join(homedir(), "Backups", "online-course-platform");
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".archive.gz")) : [];
  if (!files.length) return { ok: false, detail: `không có bản sao lưu trong ${dir}` };
  const newest = files.map((f) => ({ f, t: statSync(join(dir, f)).mtimeMs })).sort((a, b) => b.t - a.t)[0];
  const hours = (Date.now() - newest.t) / 36e5;
  return { ok: hours < 26, detail: `${files.length} bản; mới nhất ${newest.f} (${hours.toFixed(1)} giờ trước)` };
});
await test("TC-09b", 9, "Đã đặt lịch sao lưu tự động (Task Scheduler)", () => {
  try {
    const out = execSync('schtasks /Query /TN "OnlineCourse-MongoBackup" /FO LIST', { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    const next = out.match(/Next Run Time:\s*(.+)/i)?.[1]?.trim();
    return { ok: true, detail: `task OnlineCourse-MongoBackup, lần chạy tới: ${next}` };
  } catch {
    return { ok: false, detail: "không tìm thấy task OnlineCourse-MongoBackup" };
  }
});
console.log("          (Kiểm tra phục hồi: chạy riêng powershell -ExecutionPolicy Bypass -File scripts\\restore-test.ps1)");

// ─────────────────────────────────────────────────────────────
section("Mục 10 — Ghi log và xử lý lỗi");
await test("TC-10a", 10, "JSON sai định dạng → 400, không lộ chi tiết lỗi", async () => {
  const res = await req(LOCAL, "/api/auth/login", { method: "POST", raw: "{bad json" });
  const text = await res.text();
  return { ok: res.status === 400 && !/at .+\.js|SyntaxError/.test(text), detail: `HTTP ${res.status}: ${text}` };
});
console.log("          (Các request bị chặn ở trên đã được ghi log JSON — xem cửa sổ terminal của backend để chụp minh chứng)");

// ─────────────────────────────────────────────────────────────
await conn.close();
const count = (s) => results.filter((r) => r.status === s).length;
console.log(`\n━━━ TỔNG KẾT ━━━\n✅ PASS: ${count("PASS")}   ❌ FAIL: ${count("FAIL")}   ⏭️  SKIP: ${count("SKIP")}   (tổng ${results.length} test)`);
for (const goal of [...new Set(results.map((r) => r.goal))]) {
  const rs = results.filter((r) => r.goal === goal);
  console.log(`  Mục ${String(goal).padEnd(3)} ${rs.map((r) => `${r.id}:${r.status}`).join("  ")}`);
}
process.exit(count("FAIL") ? 1 : 0);
