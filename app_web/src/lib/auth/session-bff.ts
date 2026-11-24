import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

const cookiePath = "/api/session";
const cookieOptions = { httpOnly: true, secure: true, sameSite: "strict" as const, path: cookiePath };
const cookieName = (token: string) => "__Secure-uam_refresh_" + createHash("sha256").update(token).digest("hex").slice(0, 32);
const failure = (status: number, code: string) => NextResponse.json({ success: false, code, message: "No se pudo completar la operación de sesión." }, { status, headers: { "Cache-Control": "no-store" } });

/** BFF del mismo origen: ningún refresh token sale en JSON ni llega a JavaScript. */
function expectedOrigin(request: NextRequest): string {
  const configured = process.env.UAM_SESSION_ORIGIN;
  if (configured) return configured;
  const host = request.headers.get("host");
  return host ? request.nextUrl.protocol + "//" + host : request.nextUrl.origin;
}

export async function sessionRoute(request: NextRequest, action: "login" | "refresh" | "logout") {
  // Origin obligatorio y cabecera no simple: rechazar formularios/CSRF incluso sin Fetch Metadata.
  if (request.headers.get("origin") !== expectedOrigin(request) ||
      request.headers.get("x-uam-session") !== "1" ||
      (request.headers.get("sec-fetch-site") !== null && request.headers.get("sec-fetch-site") !== "same-origin")) {
    return failure(403, "CSRF_REJECTED");
  }
  const authorization = request.headers.get("authorization");
  const token = authorization?.match(/^Bearer ([A-Za-z0-9_.-]{1,8192})$/)?.[1];
  if (action !== "login" && !token) return failure(401, "AUTH_REQUIRED");
  const oldCookie = token ? cookieName(token) : null;
  const refreshToken = oldCookie ? request.cookies.get(oldCookie)?.value : undefined;
  if (action === "refresh" && !refreshToken) return failure(401, "REFRESH_REQUIRED");
  let payload: unknown;
  let portal: unknown;
  if (action === "login") {
    if (!request.headers.get("content-type")?.startsWith("application/json")) return failure(415, "INVALID_CONTENT_TYPE");
    try { payload = await request.json(); } catch { return failure(400, "INVALID_JSON"); }
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) return failure(400, "INVALID_LOGIN");
    const input = payload as Record<string, unknown>;
    portal = input.portalTrack;
    payload = { ...(typeof input.cif === "string" ? { cif: input.cif } : { email: input.email }), password: input.password };
  } else if (refreshToken) payload = { refreshToken };
  const upstream = (process.env.UAM_API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000/api").replace(/\/+$/, "");
  try {
    const result = await fetch(`${upstream}/auth/${action}`, {
      method: "POST", cache: "no-store", credentials: "omit", redirect: "error",
      headers: { "Content-Type": "application/json", ...(action !== "login" ? { Authorization: `Bearer ${token}` } : {}) },
      ...(payload !== undefined ? { body: JSON.stringify(payload) } : {}),
      signal: AbortSignal.timeout(15000),
    });
    const body = await result.json();
    if (!body || typeof body !== "object") return failure(502, "INVALID_AUTH_RESPONSE");
    const data = body.data && typeof body.data === "object" ? body.data : null;
    if (action === "login" && result.ok && body.success === true && !(portal === "company" ? data?.user?.role === "COMPANY" : portal === "participant" ? ["STUDENT", "ALUMNI"].includes(data?.user?.role) : ["STUDENT", "ALUMNI", "COMPANY"].includes(data?.user?.role))) {
      // Revocar la sesión emitida para un portal ajeno antes de responder.
      const revoked = await fetch(`${upstream}/auth/logout`, { method: "POST", cache: "no-store", credentials: "omit", redirect: "error",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${data?.token}` },
        body: JSON.stringify({ refreshToken: data?.refreshToken }), signal: AbortSignal.timeout(15000) });
      return failure(revoked.ok ? 403 : 503, revoked.ok ? "WRONG_PORTAL" : "SESSION_UNAVAILABLE");
    }
    const nextRefresh = data?.refreshToken;
    if (data) delete data.refreshToken;
    // Un upstream defectuoso tampoco puede filtrar el secreto a nivel raíz.
    delete body.refreshToken;
    if (result.ok && body.success === true && action !== "logout" &&
        (typeof data?.token !== "string" || typeof nextRefresh !== "string" || !nextRefresh)) {
      return failure(502, "INVALID_AUTH_RESPONSE");
    }
    const response = NextResponse.json(body, { status: result.status, headers: { "Cache-Control": "no-store", Pragma: "no-cache" } });
    if (oldCookie && (result.status === 401 || (result.ok && body.success === true))) {
      response.cookies.set(oldCookie, "", { ...cookieOptions, maxAge: 0 });
    }
    if (result.ok && body.success === true && action !== "logout") {
      response.cookies.set(cookieName(data.token), nextRefresh, { ...cookieOptions, maxAge: 30 * 24 * 60 * 60 });
    }
    return response;
  } catch {
    return failure(503, "SESSION_UNAVAILABLE");
  }
}
