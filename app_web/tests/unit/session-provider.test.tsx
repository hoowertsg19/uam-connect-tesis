import { act, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  SessionProvider,
  useSession,
} from "@/features/auth/context/session-provider";
import {
  TAB_SESSION_CONTROL_PREFIX,
  TAB_SESSION_STORAGE_KEY,
  TabSessionStore,
  tabSessionStore,
} from "@/lib/auth";
import type { Role } from "@/types/api";

function makeTestJwt(claims: {
  userId: string;
  role: Role;
  authVersion?: number;
  exp?: number;
}): string {
  const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
  const payload = btoa(
    JSON.stringify({
      userId: claims.userId,
      role: claims.role,
      authVersion: claims.authVersion ?? 0,
      exp: claims.exp ?? Math.floor(Date.now() / 1000) + 3600,
    }),
  )
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
  return `${header}.${payload}.test-signature`;
}

function SessionProbe({
  onChange,
}: {
  onChange: (snap: ReturnType<typeof useSession>) => void;
}) {
  const session = useSession();
  onChange(session);
  return (
    <div>
      <span data-testid="status">{session.status}</span>
      <span data-testid="email">{session.user?.email ?? "none"}</span>
      <span data-testid="role">{session.user?.role ?? "none"}</span>
      <span data-testid="reason">{session.terminationReason ?? "none"}</span>
    </div>
  );
}

describe("SessionProvider y aislamiento D02", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    window.localStorage.clear();
    window.name = "";
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("guarda la sesión tras el login en tabSessionStore sin usar localStorage ni cookies", async () => {
    const token = makeTestJwt({ userId: "stu-1", role: "STUDENT" });
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          message: "Login exitoso.",
          data: {
            token,
            requiresEmailVerification: false,
            verificationRequestId: null,
            requiresRegistrationReview: false,
            mustChangePassword: false,
            user: {
              id: "stu-1",
              email: "ana.perez@uamv.edu.ni",
              role: "STUDENT",
              approvalStatus: "APPROVED",
              verified: true,
              emailVerified: true,
              canApply: true,
              profilePictureUrl: null,
              firstName: "Ana",
              lastName: "Pérez",
            },
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    let latest!: ReturnType<typeof useSession>;
    render(
      <SessionProvider>
        <SessionProbe onChange={(s) => (latest = s)} />
      </SessionProvider>,
    );

    await waitFor(() => expect(latest.status).toBe("unauthenticated"));

    await act(async () => {
      const result = await latest.signIn("participant", {
        email: "ana.perez@uamv.edu.ni",
        password: "Password1!",
      });
      expect(result.ok).toBe(true);
    });

    expect(latest.status).toBe("authenticated");
    expect(latest.user?.email).toBe("ana.perez@uamv.edu.ni");
    expect(latest.user?.role).toBe("STUDENT");
    expect(tabSessionStore.read()).toBe(token);
    expect(window.localStorage.length).toBe(0);
    expect(window.name.startsWith(TAB_SESSION_CONTROL_PREFIX)).toBe(true);
  });

  it("restaura y revalida la sesión contra /api/auth/me al recargar sin mostrar sesión anterior", async () => {
    const token = makeTestJwt({ userId: "comp-1", role: "COMPANY" });
    tabSessionStore.write(token);

    let resolveMe!: (value: Response) => void;
    const mePromise = new Promise<Response>((resolve) => {
      resolveMe = resolve;
    });

    vi.stubGlobal("fetch", vi.fn().mockReturnValue(mePromise));

    let latest!: ReturnType<typeof useSession>;
    render(
      <SessionProvider>
        <SessionProbe onChange={(s) => (latest = s)} />
      </SessionProvider>,
    );

    // Durante la restauración el usuario permanece null (sin fugas de estado previo).
    expect(latest.status).toBe("restoring");
    expect(latest.user).toBeNull();

    await act(async () => {
      resolveMe(
        new Response(
          JSON.stringify({
            success: true,
            message: "Sesión vigente.",
            data: {
              id: "comp-1",
              email: "talento@empresa.ni",
              role: "COMPANY",
              mustChangePassword: false,
              approvalStatus: "APPROVED",
              verified: true,
              emailVerified: true,
              canApply: false,
              authVersion: 0,
              firstName: null,
              lastName: null,
              requiresEmailVerification: false,
              requiresRegistrationReview: false,
              verificationRequestId: null,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    });

    await waitFor(() => expect(latest.status).toBe("authenticated"));
    expect(latest.user?.email).toBe("talento@empresa.ni");
    expect(latest.user?.role).toBe("COMPANY");
  });

  it("reemplaza la sesión por correo al salir y entrar como otra cuenta por CIF", async () => {
    const firstToken = makeTestJwt({ userId: "stu-1", role: "STUDENT" });
    const nextToken = makeTestJwt({ userId: "alumni-2", role: "ALUMNI" });
    function loginReply(token: string, id: string, role: Role) {
      return Response.json({
        success: true,
        data: {
          token,
          mustChangePassword: false,
          requiresEmailVerification: false,
          requiresRegistrationReview: false,
          verificationRequestId: null,
          user: { id, email: `${id}@example.invalid`, role, approvalStatus: "APPROVED", verified: true, emailVerified: true },
        },
      });
    }
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(loginReply(firstToken, "stu-1", "STUDENT"))
      .mockResolvedValueOnce(Response.json({ success: true }))
      .mockResolvedValueOnce(loginReply(nextToken, "alumni-2", "ALUMNI")));

    let latest!: ReturnType<typeof useSession>;
    render(<SessionProvider><SessionProbe onChange={(value) => { latest = value; }} /></SessionProvider>);
    await waitFor(() => expect(latest.status).toBe("unauthenticated"));
    await act(async () => {
      expect((await latest.signIn("participant", { email: "stu-1@example.invalid", password: "Synthetic!" })).ok).toBe(true);
    });
    expect(tabSessionStore.read()).toBe(firstToken);
    await act(async () => { await latest.signOut(); });
    expect(tabSessionStore.read()).toBeNull();
    await act(async () => {
      expect((await latest.signIn("participant", { cif: "00001234", password: "Synthetic!" })).ok).toBe(true);
    });
    expect(tabSessionStore.read()).toBe(nextToken);
    expect(latest.user?.id).toBe("alumni-2");
    expect(latest.user?.role).toBe("ALUMNI");
  });

  it("invalida tokens expirados cuando el BFF rechaza su renovación", async () => {
    const expiredToken = makeTestJwt({
      userId: "stu-expired",
      role: "STUDENT",
      exp: Math.floor(Date.now() / 1000) - 120,
    });
    tabSessionStore.write(expiredToken);

    const fetchMock = vi.fn().mockResolvedValue(Response.json({ success: false, code: "REFRESH_REQUIRED" }, { status: 401 }));
    vi.stubGlobal("fetch", fetchMock);

    let latest!: ReturnType<typeof useSession>;
    render(
      <SessionProvider>
        <SessionProbe onChange={(s) => (latest = s)} />
      </SessionProvider>,
    );

    await waitFor(() => expect(latest.status).toBe("unauthenticated"));
    expect(latest.terminationReason).toBe("expired");
    expect(tabSessionStore.read()).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith("/api/session/refresh", expect.objectContaining({ credentials: "same-origin" }));
  });

  it("invalida y limpia la pestaña cuando el servidor responde 401 SESSION_REVOKED", async () => {
    const token = makeTestJwt({ userId: "stu-revoked", role: "ALUMNI" });
    tabSessionStore.write(token);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            success: false,
            code: "SESSION_REVOKED",
            data: null,
            message: "Tu sesión fue revocada. Inicia sesión nuevamente.",
          }),
          { status: 401, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );

    let latest!: ReturnType<typeof useSession>;
    render(
      <SessionProvider>
        <SessionProbe onChange={(s) => (latest = s)} />
      </SessionProvider>,
    );

    await waitFor(() => expect(latest.status).toBe("unauthenticated"));
    expect(latest.terminationReason).toBe("revoked");
    expect(tabSessionStore.read()).toBeNull();
    expect(window.sessionStorage.getItem(TAB_SESSION_STORAGE_KEY)).toBeNull();
  });

  it("evita condiciones de carrera cuando se cierra sesión mientras hay una revalidación en curso", async () => {
    const oldToken = makeTestJwt({ userId: "stu-race", role: "STUDENT" });
    tabSessionStore.write(oldToken);

    let resolveLateResponse!: (value: Response) => void;
    const latePromise = new Promise<Response>((resolve) => {
      resolveLateResponse = resolve;
    });

    vi.stubGlobal("fetch", vi.fn((url) => String(url).endsWith("/api/session/logout")
      ? Promise.resolve(new Response(JSON.stringify({ success: true, data: null }), { status: 200 }))
      : latePromise));

    let latest!: ReturnType<typeof useSession>;
    render(
      <SessionProvider>
        <SessionProbe onChange={(s) => (latest = s)} />
      </SessionProvider>,
    );

    expect(latest.status).toBe("restoring");

    await act(async () => {
      await latest.signOut("logged_out");
    });

    // Llega la respuesta tardía de la generación anterior; debe descartarse.
    await act(async () => {
      resolveLateResponse(
        new Response(
          JSON.stringify({
            success: true,
            message: "Sesión vigente.",
            data: {
              id: "stu-race",
              email: "tardia@uamv.edu.ni",
              role: "STUDENT",
              mustChangePassword: false,
              approvalStatus: "APPROVED",
              verified: true,
              emailVerified: true,
              canApply: true,
              authVersion: 0,
              firstName: "Tardía",
              lastName: "Prueba",
              requiresEmailVerification: false,
              requiresRegistrationReview: false,
              verificationRequestId: null,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    });

    expect(latest.status).toBe("unauthenticated");
    expect(latest.user).toBeNull();
    expect(tabSessionStore.read()).toBeNull();
  });

  it("mantiene independencia entre dos pestañas aisladas en TabSessionStore", () => {
    const createAdapter = () => {
      const sessionMap = new Map<string, string>();
      let control = "";
      return {
        readRecord: () => sessionMap.get(TAB_SESSION_STORAGE_KEY) ?? null,
        writeRecord: (v: string) => {
          sessionMap.set(TAB_SESSION_STORAGE_KEY, v);
        },
        removeRecord: () => {
          sessionMap.delete(TAB_SESSION_STORAGE_KEY);
        },
        readControl: () => control,
        writeControl: (v: string) => {
          control = v;
        },
        retireLegacy: () => {},
      };
    };

    const storeTabA = new TabSessionStore(createAdapter());
    const storeTabB = new TabSessionStore(createAdapter());

    const tokenA = makeTestJwt({ userId: "a", role: "STUDENT" });
    const tokenB = makeTestJwt({ userId: "b", role: "COMPANY" });

    storeTabA.write(tokenA);
    storeTabB.write(tokenB);

    expect(storeTabA.read()).toBe(tokenA);
    expect(storeTabB.read()).toBe(tokenB);

    storeTabA.clear();
    expect(storeTabA.read()).toBeNull();
    expect(storeTabB.read()).toBe(tokenB);
  });
});
