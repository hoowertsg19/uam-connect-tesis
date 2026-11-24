import { ApiError } from "@/lib/api/errors";
import { tabSessionStore } from "./tab-session-store";

const pending = new Map<string, Promise<string | null>>();

export function refreshAccessToken(expected: string): Promise<string | null> {
  const active = pending.get(expected);
  if (active) return active;
  const operation = (async () => {
    if (tabSessionStore.read() !== expected) return null;
    const response = await fetch("/api/session/refresh", {
      method: "POST", credentials: "same-origin", cache: "no-store", redirect: "error",
      headers: { Authorization: `Bearer ${expected}`, "X-UAM-Session": "1" },
      signal: AbortSignal.timeout(15000),
    });
    const body = await response.json();
    if (tabSessionStore.read() !== expected) return null;
    if (!response.ok || body.success !== true) {
      if (response.status === 401) return null;
      throw new ApiError({ kind: "http", status: response.status, code: "SESSION_UNAVAILABLE", message: "No se pudo renovar la sesión. Intenta nuevamente." });
    }
    if (typeof body.data?.token !== "string" || !body.data.token) throw new ApiError({ kind: "invalid_response", message: "No se pudo renovar la sesión." });
    tabSessionStore.write(body.data.token);
    return body.data.token as string;
  })();
  pending.set(expected, operation);
  void operation.finally(() => { if (pending.get(expected) === operation) pending.delete(expected); }).catch(() => {});
  return operation;
}

/** Solo una expiración JWT comprobable permite renovación anticipada. */
export function accessTokenExpired(token: string): boolean {
  try {
    const payload = JSON.parse(atob((token.split(".")[1] ?? "").replace(/-/g, "+").replace(/_/g, "/")));
    return typeof payload.exp === "number" && payload.exp * 1000 <= Date.now();
  } catch { return false; }
}

export async function revokeWebSession(expected: string): Promise<string | null> {
  const renewed = await pending.get(expected);
  const token = renewed ?? expected;
  if (tabSessionStore.read() !== token) return null;
  const response = await fetch("/api/session/logout", {
    method: "POST", credentials: "same-origin", cache: "no-store", redirect: "error",
    headers: { Authorization: `Bearer ${token}`, "X-UAM-Session": "1" },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok && response.status !== 401) throw new ApiError({ kind: "http", status: response.status, message: "No se pudo cerrar la sesión en el servidor. Intenta nuevamente." });
  return token;
}
