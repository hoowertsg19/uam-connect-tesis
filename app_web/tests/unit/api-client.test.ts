import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiClient, ApiError, buildApiUrl, getApiBaseUrl, isAbortLikeError } from "@/lib/api";

describe("ApiClient y configuración de backend", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("normaliza la URL base desde variable de entorno", () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://127.0.0.1:5050/api///");
    expect(getApiBaseUrl()).toBe("http://127.0.0.1:5050/api");
    expect(buildApiUrl("/jobs/public")).toBe("http://127.0.0.1:5050/api/jobs/public");
  });

  it("inyecta Bearer token, usa credentials omit y desenvuelve { success, data }", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: { version: "2.0", updatedAt: "2026-01-01T00:00:00Z" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const client = new ApiClient({ getToken: () => "tab-jwt-value" });
    const data = await client.get<{ version: string }>("/auth/privacy-policy");

    expect(data.version).toBe("2.0");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.credentials).toBe("omit");
    expect((init.headers as Headers).get("Authorization")).toBe("Bearer tab-jwt-value");
  });

  it("dispara onUnauthorized ante 401 sin filtrar el JWT en el error", async () => {
    const onUnauthorized = vi.fn();
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: false,
          code: "AUTH_REVOKED",
          message: "Token inválido eyJhbGciOiJIUzI1NiJ9.payload.sig",
        }),
        { status: 401, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const client = new ApiClient({
      getToken: () => "secret-jwt",
      onUnauthorized,
    });

    await expect(client.get("/profile")).rejects.toMatchObject({
      name: "ApiError",
      kind: "http",
      status: 401,
      code: "AUTH_REVOKED",
    });

    try {
      await client.get("/profile");
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).message).not.toContain("eyJhbGciOi");
    }

    expect(onUnauthorized).toHaveBeenCalledWith("AUTH_REVOKED");
  });

  it("rechaza peticiones auth='required' antes de llamar a fetch si no hay token", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const client = new ApiClient({ getToken: () => null });

    await expect(
      client.get("/applications/me", { auth: "required" }),
    ).rejects.toMatchObject({
      status: 401,
      code: "AUTH_REQUIRED",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("maneja cancelación mediante AbortController sin error no controlado", async () => {
    const controller = new AbortController();
    controller.abort();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const client = new ApiClient();

    try {
      await client.get("/jobs", { signal: controller.signal });
      throw new Error("Debió lanzar error por cancelación");
    } catch (error) {
      expect(isAbortLikeError(error)).toBe(true);
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).kind).toBe("aborted");
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
