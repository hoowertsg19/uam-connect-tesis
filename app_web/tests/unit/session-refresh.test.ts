import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tabSessionStore } from "@/lib/auth/tab-session-store";
import { refreshAccessToken, revokeWebSession } from "@/lib/auth/session-refresh";
beforeEach(() => { sessionStorage.clear(); window.name = ""; });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
describe("SEC-02 renovación de pestaña", () => {
  it("comparte una renovación concurrente sin leer ni persistir refresh", async () => {
    tabSessionStore.write("old-access");
    let finish!: (response: Response) => void;
    const fetch = vi.fn(() => new Promise<Response>(resolve => { finish = resolve; })); vi.stubGlobal("fetch", fetch);
    const first = refreshAccessToken("old-access"); const second = refreshAccessToken("old-access");
    expect(first).toBe(second); expect(fetch).toHaveBeenCalledTimes(1);
    finish(Response.json({ success: true, data: { token: "new-access" } }));
    expect(await first).toBe("new-access"); expect(tabSessionStore.read()).toBe("new-access");
    expect(sessionStorage.getItem("uam.session.v2")).not.toContain("refresh");
  });
  it("descarta una renovación tardía tras cambiar de cuenta", async () => {
    tabSessionStore.write("old-access");
    let finish!: (response: Response) => void;
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(resolve => { finish = resolve; })));
    const request = refreshAccessToken("old-access"); tabSessionStore.write("different-account");
    finish(Response.json({ success: true, data: { token: "new-access" } }));
    expect(await request).toBeNull(); expect(tabSessionStore.read()).toBe("different-account");
  });
  it("mantiene credenciales locales ante desconexión para reintentar", async () => {
    tabSessionStore.write("old-access"); vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    await expect(refreshAccessToken("old-access")).rejects.toThrow("offline");
    expect(tabSessionStore.read()).toBe("old-access");
    await expect(revokeWebSession("old-access")).rejects.toThrow("offline");
    expect(tabSessionStore.read()).toBe("old-access");
  });
  it("logout espera la rotación pendiente y revoca el access resultante", async () => {
    tabSessionStore.write("old-access"); let finish!: (response: Response) => void;
    const fetch = vi.fn().mockImplementationOnce(() => new Promise<Response>(resolve => { finish = resolve; })).mockResolvedValueOnce(Response.json({ success: true })); vi.stubGlobal("fetch", fetch);
    const refresh = refreshAccessToken("old-access"); const logout = revokeWebSession("old-access");
    expect(fetch).toHaveBeenCalledTimes(1); finish(Response.json({ success: true, data: { token: "new-access" } }));
    await refresh; expect(await logout).toBe("new-access");
    expect(fetch.mock.calls[1]?.[1].headers.Authorization).toBe("Bearer new-access");
  });
});
