// @vitest-environment node
import { createHash } from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { sessionRoute } from "@/lib/auth/session-bff";

const origin = "https://portal.example.invalid";
const name = (token: string) => "__Secure-uam_refresh_" + createHash("sha256").update(token).digest("hex").slice(0, 32);
function request(action: string, token?: string, cookie?: string, extra: Record<string, string | undefined> = {}) {
  return new NextRequest(`${origin}/api/session/${action}`, { method: "POST", headers: {
    Origin: origin, "Sec-Fetch-Site": "same-origin", "X-UAM-Session": "1", "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(cookie ? { Cookie: cookie } : {}), ...Object.fromEntries(Object.entries(extra).filter((entry): entry is [string, string] => typeof entry[1] === "string")),
  }, ...(action === "login" ? { body: JSON.stringify({ email: "synthetic@example.invalid", password: "Synthetic!", portalTrack: "participant" }) } : {}) });
}
function reply(token = "new-access", refreshToken = "refresh-secret", role = "STUDENT") { return Response.json({ success: true, data: { token, refreshToken, user: { role } } }); }
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
describe("SEC-02 BFF del portal", () => {
  it.each([{ Origin: "https://attacker.invalid" }, { Origin: "" }, { "X-UAM-Session": "" }, { "Sec-Fetch-Site": "cross-site" }])("rechaza CSRF sin contactar Express: %s", async (headers) => {
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    const response = await sessionRoute(request("login", undefined, undefined, headers), "login");
    expect(response.status).toBe(403); expect(fetch).not.toHaveBeenCalled();
  });
  it("oculta refresh y emite cookie Secure HttpOnly Strict sin debilitar localhost", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply()));
    const response = await sessionRoute(request("login"), "login");
    expect(response.status).toBe(200);
    expect(JSON.stringify(await response.json())).not.toContain("refresh-secret");
    const cookie = response.headers.get("set-cookie")!;
    expect(cookie).toContain(name("new-access"));
    for (const setting of ["HttpOnly", "Secure", "SameSite=strict", "Path=/api/session"]) expect(cookie).toContain(setting);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
  it("elige solo la cookie asociada al access y rota sin tocar otra pestaña", async () => {
    const fetch = vi.fn().mockResolvedValue(reply()); vi.stubGlobal("fetch", fetch);
    const response = await sessionRoute(request("refresh", "access-a", `${name("access-a")}=refresh-a; ${name("access-b")}=refresh-b`), "refresh");
    expect(JSON.parse(fetch.mock.calls[0]?.[1].body)).toEqual({ refreshToken: "refresh-a" });
    expect(response.headers.get("set-cookie")).toContain(name("access-a") + "=");
    expect(response.headers.get("set-cookie")).not.toContain(name("access-b"));
    expect(JSON.stringify(await response.json())).not.toContain("refresh-secret");
  });
  it("no renueva sin cookie aunque haya otra pestaña autenticada", async () => {
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    expect((await sessionRoute(request("refresh", "access-a", `${name("access-b")}=refresh-b`), "refresh")).status).toBe(401);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("conserva cookie ante fallo transitorio de logout y permite fallback para access expirado", async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ success: false }, { status: 503 })); vi.stubGlobal("fetch", fetch);
    const response = await sessionRoute(request("logout", "access-a", `${name("access-a")}=refresh-a`), "logout");
    expect(response.status).toBe(503); expect(response.headers.get("set-cookie")).toBeNull();
    expect(JSON.parse(fetch.mock.calls[0]?.[1].body)).toEqual({ refreshToken: "refresh-a" });
  });
  it("elimina cookie al confirmar revocación", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ success: true })));
    const response = await sessionRoute(request("logout", "access-a", `${name("access-a")}=refresh-a`), "logout");
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
  });
  it("revoca sesión de portal incorrecto antes de enviar cookies", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(reply("admin-access", "admin-refresh", "ADMIN")).mockResolvedValueOnce(Response.json({ success: true })); vi.stubGlobal("fetch", fetch);
    const response = await sessionRoute(request("login"), "login");
    expect(response.status).toBe(403); expect(response.headers.get("set-cookie")).toBeNull();
    expect(fetch.mock.calls[1]?.[0]).toMatch(/\/auth\/logout$/);
    expect(JSON.stringify(await response.json())).not.toContain("admin-refresh");
  });
});
