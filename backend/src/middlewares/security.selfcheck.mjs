// Chạy: node src/middlewares/security.selfcheck.mjs — kiểm tra nhanh các middleware bảo mật.
import assert from "node:assert";
import express from "express";
import helmet from "helmet";
import { apiLimiter, authLimiter, errorHandler, rejectMongoOperators, securityLogger } from "./security.middleware.js";

const app = express();
app.set("trust proxy", 1);
app.use(helmet(), securityLogger, apiLimiter, express.json(), rejectMongoOperators);
app.post("/login", authLimiter, (req, res) => res.status(req.body?.password === "ok" ? 200 : 401).json({}));
app.get("/boom", () => { throw new Error("secret detail"); });
app.use(errorHandler);

const server = app.listen(0);
const url = `http://127.0.0.1:${server.address().port}`;
const post = (body, raw) => fetch(`${url}/login`, { method: "POST", headers: { "content-type": "application/json" }, body: raw ?? JSON.stringify(body) });

assert.equal((await post({ email: { $ne: null }, password: { $ne: null } })).status, 400);
assert.equal((await post({ filter: [{ "a.b": 1 }] })).status, 400);
assert.equal((await fetch(`${url}/login?x=1`, { method: "POST" })).status, 401);
assert.equal((await post(null, "{bad json")).status, 400);
const boom = await fetch(`${url}/boom`);
assert.equal(boom.status, 500);
assert.ok(!(await boom.text()).includes("secret detail"));
assert.ok(boom.headers.get("content-security-policy"));
assert.equal(boom.headers.get("x-powered-by"), null);
assert.equal((await post({ password: "ok" })).status, 200); // thành công không bị tính
let last;
for (let i = 0; i < 12; i++) last = (await post({ password: "wrong" })).status;
assert.equal(last, 429);
server.close();
console.log("security self-check: OK");
