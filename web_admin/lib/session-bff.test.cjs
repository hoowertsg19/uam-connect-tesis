/* eslint-disable @typescript-eslint/no-require-imports */
const { test, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { NextRequest } = require("next/server");
const fs = require("node:fs");
const ts = require("typescript");
const Module = require("node:module");
const m = new Module(__filename + ".fixture"); m.filename = __filename; m.paths = module.paths;
m._compile(ts.transpileModule(fs.readFileSync("lib/session-bff.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, __filename);
const { sessionRoute } = m.exports;
const originalFetch = global.fetch;
afterEach(() => { global.fetch = originalFetch; });
const origin = "https://admin.example.invalid";
const name = token => "__Secure-uam_refresh_" + createHash("sha256").update(token).digest("hex").slice(0, 32);
function request(action, extra = {}) { return new NextRequest(`${origin}/api/session/${action}`, { method: "POST", headers: { Origin: origin, "X-UAM-Session": "1", "Sec-Fetch-Site": "same-origin", "Content-Type": "application/json", ...extra }, ...(action === "login" ? { body: JSON.stringify({ email: "synthetic@example.invalid", password: "Synthetic!" }) } : {}) }); }
test("BFF admin rechaza origen cruzado y cabecera ausente sin llamar Express", async () => {
  global.fetch = async () => { throw Error("upstream unexpected"); };
  for (const extra of [{ Origin: "https://attacker.invalid" }, { Origin: "" }, { "X-UAM-Session": "" }, { "Sec-Fetch-Site": "cross-site" }]) assert.equal((await sessionRoute(request("login", extra), "login")).status, 403);
});
test("BFF admin oculta refresh y fija cookie Secure HttpOnly Strict", async () => {
  global.fetch = async () => Response.json({ success: true, data: { token: "access-a", refreshToken: "refresh-a", user: { role: "ADMIN" } } });
  const response = await sessionRoute(request("login"), "login");
  assert.equal(response.status, 200);
  assert.equal(JSON.stringify(await response.json()).includes("refresh-a"), false);
  for (const setting of [name("access-a"), "HttpOnly", "Secure", "SameSite=strict", "Path=/api/session"]) assert.ok(response.headers.get("set-cookie").includes(setting));
});
test("BFF admin rechaza participante y revoca la sesión emitida", async () => {
  const calls = [];
  global.fetch = async (url) => { calls.push(url); return calls.length === 1 ? Response.json({ success: true, data: { token: "access-a", refreshToken: "refresh-a", user: { role: "STUDENT" } } }) : Response.json({ success: true }); };
  const response = await sessionRoute(request("login"), "login");
  assert.equal(response.status, 403); assert.match(calls[1], /\/auth\/logout$/); assert.equal(response.headers.get("set-cookie"), null);
});
test("BFF admin separa pestañas y conserva cookie si logout falla", async () => {
  const calls = [];
  global.fetch = async (url, init) => { calls.push({ url, init }); return Response.json({ success: false }, { status: 503 }); };
  const response = await sessionRoute(request("logout", { Authorization: "Bearer access-a", Cookie: `${name("access-a")}=refresh-a; ${name("access-b")}=refresh-b` }), "logout");
  assert.equal(response.status, 503); assert.equal(response.headers.get("set-cookie"), null);
  assert.deepEqual(JSON.parse(calls[0].init.body), { refreshToken: "refresh-a" });
});
