import { accessTokenExpired } from "@/lib/auth/session-refresh";
import { buildApiUrl } from "./config";
import { r2FilesEnabled, r2TransferUrl, stagedFile, transferFailure } from "./r2-transfer";
import { cvFileTypes, CV_MAX_BYTES, cvResponseName, isCvMime } from "@/lib/cv-file";
import {
  ApiError,
  defaultHttpErrorMessage,
  isAbortLikeError,
  normalizeApiError,
} from "./errors";
import type { ApiEnvelope } from "@/types/api";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface TokenProvider {
  getToken: () => string | null;
  refreshToken?: (expected: string) => Promise<string | null>;
  onUnauthorized?: (code?: string) => void;
}

export interface ApiRequestOptions {
  method?: HttpMethod;
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  /** Por defecto las peticiones autenticadas adjuntan el token de la pestaña activa. */
  auth?: "required" | "optional" | "none";
  /** Tiempo máximo en ms antes de abortar la solicitud (por defecto 15s). */
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 15_000;

function isEnvelope(value: unknown): value is ApiEnvelope<unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    "success" in value &&
    typeof (value as { success: unknown }).success === "boolean" &&
    ("data" in value || typeof (value as { message?: unknown }).message === "string")
  );
}

function sanitizeServerMessage(message: unknown, status: number): string {
  if (typeof message !== "string") return defaultHttpErrorMessage(status);
  const trimmed = message.trim();
  if (!trimmed || trimmed.length > 300) return defaultHttpErrorMessage(status);
  // Evitar filtrar tokens JWT si alguna respuesta anómala los devolviera en texto.
  if (/eyJ[A-Za-z0-9_-]+\./.test(trimmed)) return defaultHttpErrorMessage(status);
  return trimmed;
}

export class ApiClient {
  private readonly tokenProvider?: TokenProvider;

  constructor(tokenProvider?: TokenProvider) {
    this.tokenProvider = tokenProvider;
  }

  private async send<T>(
    path: string,
    options: ApiRequestOptions = {},
    output: "json" | "cv" | "jpeg" | "xlsx" = "json",
    retried = false,
  ): Promise<T> {
    const {
      method = "GET",
      body,
      headers = {},
      signal,
      auth = "optional",
      timeoutMs = DEFAULT_TIMEOUT_MS,
    } = options;

    if (signal?.aborted) {
      throw new ApiError({
        kind: "aborted",
        message: "La operación fue cancelada.",
        code: "REQUEST_ABORTED",
      });
    }

    const requestHeaders = new Headers(headers);
    if (!requestHeaders.has("Accept")) {
      const types = {
        json: "application/json",
        cv: [...Object.keys(cvFileTypes), "application/json"].join(", "),
        jpeg: "image/jpeg, application/json",
        xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/json",
      };
      requestHeaders.set("Accept", types[output]);
    }

    let token =
      auth === "none" ? null : (this.tokenProvider?.getToken() ?? null);
    if (token && accessTokenExpired(token) && this.tokenProvider?.refreshToken) {
      const expected = token;
      token = await this.tokenProvider.refreshToken(expected);
      if (!token && this.tokenProvider.getToken() === expected) this.tokenProvider.onUnauthorized?.("SESSION_REVOKED");
    }
    if (auth === "required" && !token) {
      throw new ApiError({
        kind: "http",
        status: 401,
        code: "AUTH_REQUIRED",
        message: "Inicia sesión para continuar.",
      });
    }
    if (token) {
      requestHeaders.set("Authorization", `Bearer ${token}`);
    }

    let serializedBody: BodyInit | undefined;
    if (body !== undefined) {
      if (typeof FormData !== "undefined" && body instanceof FormData) {
        serializedBody = body;
      } else {
        if (!requestHeaders.has("Content-Type")) {
          requestHeaders.set("Content-Type", "application/json");
        }
        serializedBody = JSON.stringify(body);
      }
    }

    const staging = stagedFile(path, body);
    if (output === "cv" && r2FilesEnabled) requestHeaders.set("X-UAM-File-Transfer", "signed");
    const timeoutController = new AbortController();
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      timeoutController.abort();
    }, staging ? Math.max(timeoutMs, 45000) : timeoutMs);

    const onExternalAbort = () => {
      timeoutController.abort();
    };
    signal?.addEventListener("abort", onExternalAbort, { once: true });

    try {
      const assertSameSession = () => {
        if (timeoutController.signal.aborted || token !== this.tokenProvider?.getToken()) {
          throw new ApiError({ kind: "aborted", message: "La sesión cambió durante la transferencia." });
        }
      };
      if (staging && body instanceof FormData) {
        assertSameSession();
        const { file, field } = staging;
        const staged = await this.send<{ url: string; ticket: string }>("/files/stage", {
          method: "POST", auth: "required", signal: timeoutController.signal,
          body: { path: "/api" + path.split("?")[0], method, field, name: file.name, size: file.size, mime: file.type },
        });
        assertSameSession();
        if (typeof staged?.ticket !== "string") throw transferFailure();
        const put = await fetch(r2TransferUrl(staged.url), {
          method: "PUT", body: file, redirect: "error", credentials: "omit", signal: timeoutController.signal,
          headers: { "Content-Type": "application/octet-stream", "If-None-Match": "*" },
        });
        if (!put.ok) throw transferFailure();
        assertSameSession();
        const fields = Object.fromEntries([...body.entries()].filter(([name, value]) => name !== field && typeof value === "string"));
        serializedBody = JSON.stringify({ ...fields, __uamFile: staged.ticket });
        requestHeaders.set("Content-Type", "application/json");
      }
      const sessionAction = path === "/auth/login" || path === "/auth/refresh" || path === "/auth/logout";
      if (sessionAction) requestHeaders.set("X-UAM-Session", "1");
      const response = await fetch(sessionAction ? path.replace("/auth/", "/api/session/") : buildApiUrl(path), {
        method,
        headers: requestHeaders,
        body: serializedBody,
        cache: "no-store",
        // Nunca enviar cookies compartidas entre pestañas: la autenticación es Bearer por pestaña (D02).
        credentials: sessionAction ? "same-origin" : "omit",
        ...(output !== "json" ? { redirect: "error" as const } : {}),
        signal: timeoutController.signal,
      });

      const contentType = response.headers.get("content-type") ?? "";
      const isJson = contentType.includes("application/json");
      let parsed: unknown = null;

      if (isJson) {
        try {
          parsed = await response.json();
        } catch {
          throw new ApiError({
            kind: "invalid_response",
            status: response.status,
            message: "La respuesta del servidor no tiene un formato JSON válido.",
            code: "INVALID_JSON",
          });
        }
      }

      if (!response.ok) {
        const envelopeCode =
          typeof parsed === "object" &&
          parsed !== null &&
          "code" in parsed &&
          typeof (parsed as { code?: unknown }).code === "string"
            ? (parsed as { code: string }).code
            : undefined;
        const serverMessage =
          typeof parsed === "object" && parsed !== null && "message" in parsed
            ? sanitizeServerMessage(
                (parsed as { message?: unknown }).message,
                response.status,
              )
            : defaultHttpErrorMessage(response.status);

        if (response.status === 401 && !retried && token && envelopeCode === "TOKEN_EXPIRED" && token === this.tokenProvider?.getToken() && this.tokenProvider?.refreshToken) {
          const renewed = await this.tokenProvider.refreshToken(token);
          if (renewed && !signal?.aborted) return this.send<T>(path, options, output, true);
        }

        if (response.status === 401 && auth !== "none" && !signal?.aborted && token === this.tokenProvider?.getToken()) {
          this.tokenProvider?.onUnauthorized?.(envelopeCode);
        }

        throw new ApiError({
          kind: "http",
          status: response.status,
          code: envelopeCode,
          message: serverMessage,
        });
      }

      if (output === "cv" && r2FilesEnabled && isJson && isEnvelope(parsed) && parsed.success) {
        assertSameSession();
        const item = parsed.data as { url?: unknown; mimeType?: unknown; byteSize?: unknown; filename?: unknown; sha256?: unknown } | undefined;
        if (!item || typeof item.mimeType !== "string" || !isCvMime(item.mimeType) || typeof item.filename !== "string") throw transferFailure();
        const remote = await fetch(r2TransferUrl(item.url), {
          cache: "no-store", credentials: "omit", redirect: "error", signal: timeoutController.signal,
        });
        if (!remote.ok || remote.headers.get("content-type")?.split(";")[0] !== item.mimeType) throw transferFailure();
        const blob = await remote.blob();
        assertSameSession();
        if (!blob.size || blob.size > CV_MAX_BYTES || (typeof item.byteSize === "number" && blob.size !== item.byteSize)) throw transferFailure();
        if (typeof item.sha256 === "string") {
          const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()));
          if ([...hash].map(byte => byte.toString(16).padStart(2, "0")).join("") !== item.sha256) throw transferFailure();
        }
        assertSameSession();
        return new File([blob], cvResponseName('attachment; filename="' + item.filename + '"', item.mimeType), { type: item.mimeType }) as T;
      }
      if (output !== "json") {
        const expectedTypes = {
          cv: null,
          jpeg: "image/jpeg",
          xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        };
        const expectedType = expectedTypes[output];
        const mime = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
        if (output === "cv" ? !isCvMime(mime) : mime !== expectedType) {
          const invalidMessages = {
            cv: "La descarga no devolvió un formato de CV válido.",
            jpeg: "La descarga no devolvió una imagen válida.",
            xlsx: "La descarga no devolvió un archivo Excel válido.",
          };
          throw new ApiError({
            kind: "invalid_response",
            status: response.status,
            message: invalidMessages[output],
          });
        }
        const file = await response.blob();
        if (signal?.aborted || token !== this.tokenProvider?.getToken()) {
          throw new ApiError({ kind: "aborted", message: "La sesión cambió durante la descarga." });
        }
        if (output === "cv" && isCvMime(mime)) {
          if (file.size < 1 || file.size > CV_MAX_BYTES) {
            throw new ApiError({ kind: "invalid_response", message: "El tamaño del CV descargado no es válido." });
          }
          return new File([file], cvResponseName(response.headers.get("content-disposition"), mime), { type: mime }) as T;
        }
        return file as T;
      }

      if (!isEnvelope(parsed)) {
        throw new ApiError({
          kind: "invalid_response",
          status: response.status,
          message: "La respuesta del servidor no cumple con el contrato esperado.",
          code: "INVALID_ENVELOPE",
        });
      }

      if (parsed.success !== true) {
        throw new ApiError({
          kind: "http",
          status: response.status,
          code: parsed.code,
          message: sanitizeServerMessage(parsed.message, response.status),
        });
      }

      return ("data" in parsed ? parsed.data : undefined) as T;
    } catch (error) {
      if (timedOut) {
        throw new ApiError({
          kind: "timeout",
          message: "La solicitud tardó demasiado en responder. Intenta nuevamente.",
          code: "REQUEST_TIMEOUT",
        });
      }
      if (isAbortLikeError(error)) {
        throw new ApiError({
          kind: "aborted",
          message: "La operación fue cancelada.",
          code: "REQUEST_ABORTED",
        });
      }
      throw normalizeApiError(error);
    } finally {
      clearTimeout(timeoutId);
      signal?.removeEventListener("abort", onExternalAbort);
    }
  }

  public request<T>(path: string, options?: ApiRequestOptions): Promise<T> {
    return this.send<T>(path, options);
  }

  public getPrivateCv(path: string, signal: AbortSignal): Promise<File> {
    return this.send<File>(path, { method: "GET", auth: "required", signal }, "cv");
  }

  public getPrivateJpeg(path: string, signal: AbortSignal): Promise<Blob> {
    return this.send<Blob>(path, { method: "GET", auth: "required", signal }, "jpeg");
  }

  public getPrivateXlsx(path: string, signal: AbortSignal): Promise<Blob> {
    return this.send<Blob>(path, { method: "GET", auth: "required", signal }, "xlsx");
  }

  public get<T>(path: string, options?: Omit<ApiRequestOptions, "method" | "body">): Promise<T> {
    return this.request<T>(path, { ...options, method: "GET" });
  }

  public post<T>(
    path: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, "method" | "body">,
  ): Promise<T> {
    return this.request<T>(path, { ...options, method: "POST", body });
  }

  public put<T>(
    path: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, "method" | "body">,
  ): Promise<T> {
    return this.request<T>(path, { ...options, method: "PUT", body });
  }

  public patch<T>(
    path: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, "method" | "body">,
  ): Promise<T> {
    return this.request<T>(path, { ...options, method: "PATCH", body });
  }

  public delete<T>(
    path: string,
    options?: Omit<ApiRequestOptions, "method" | "body">,
  ): Promise<T> {
    return this.request<T>(path, { ...options, method: "DELETE" });
  }
}
