import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ProtectedRouteGuard } from "@/features/auth/components/protected-route-guard";
import { SessionProvider } from "@/features/auth/context/session-provider";
import { tabSessionStore } from "@/lib/auth";
import type { Role } from "@/types/api";

const mockReplace = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: mockReplace,
    prefetch: vi.fn(),
  }),
}));

function makeTestJwt(role: Role, expOffsetSeconds = 3600): string {
  const h = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const p = btoa(
    JSON.stringify({
      userId: "usr-guard-1",
      role,
      authVersion: 0,
      exp: Math.floor(Date.now() / 1000) + expOffsetSeconds,
    }),
  );
  return `${h}.${p}.sig`;
}

describe("ProtectedRouteGuard — Autorización por rol y estados de sesión", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    window.localStorage.clear();
    window.name = "";
    mockReplace.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("muestra estado de restauración y no expone contenido si no hay sesión", async () => {
    render(
      <SessionProvider>
        <ProtectedRouteGuard
          allowedRoles={["STUDENT", "ALUMNI"]}
          loginTrack="participant"
        >
          <div>Contenido Privado Participante</div>
        </ProtectedRouteGuard>
      </SessionProvider>,
    );

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/login");
    });
    expect(
      screen.queryByText("Contenido Privado Participante"),
    ).not.toBeInTheDocument();
  });

  it("redirige a login con motivo 'expired' si la sesión expiró antes de entrar", async () => {
    tabSessionStore.write(makeTestJwt("COMPANY", -300));
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ success: false }, { status: 401 })));

    render(
      <SessionProvider>
        <ProtectedRouteGuard allowedRoles={["COMPANY"]} loginTrack="company">
          <div>Contenido Privado Empresa</div>
        </ProtectedRouteGuard>
      </SessionProvider>,
    );

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/company-login?reason=expired");
    });
    expect(
      screen.queryByText("Contenido Privado Empresa"),
    ).not.toBeInTheDocument();
  });

  it("permite acceso cuando el rol autenticado en /api/auth/me coincide con allowedRoles", async () => {
    tabSessionStore.write(makeTestJwt("STUDENT"));

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            success: true,
            message: "Sesión vigente.",
            data: {
              id: "usr-guard-1",
              email: "alumno@uamv.edu.ni",
              role: "STUDENT",
              mustChangePassword: false,
              approvalStatus: "APPROVED",
              verified: true,
              emailVerified: true,
              canApply: true,
              authVersion: 0,
              firstName: "Alumno",
              lastName: "Prueba",
              requiresEmailVerification: false,
              requiresRegistrationReview: false,
              verificationRequestId: null,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );

    render(
      <SessionProvider>
        <ProtectedRouteGuard
          allowedRoles={["STUDENT", "ALUMNI"]}
          loginTrack="participant"
        >
          <div>Contenido Privado Participante</div>
        </ProtectedRouteGuard>
      </SessionProvider>,
    );

    expect(
      await screen.findByText("Contenido Privado Participante"),
    ).toBeInTheDocument();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("bloquea el acceso y redirige a /route-denied si una cuenta participante intenta abrir ruta empresa", async () => {
    tabSessionStore.write(makeTestJwt("ALUMNI"));

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            success: true,
            message: "Sesión vigente.",
            data: {
              id: "usr-guard-1",
              email: "egresado@uamv.edu.ni",
              role: "ALUMNI",
              mustChangePassword: false,
              approvalStatus: "APPROVED",
              verified: true,
              emailVerified: true,
              canApply: true,
              authVersion: 0,
              firstName: "Egresado",
              lastName: "UAM",
              requiresEmailVerification: false,
              requiresRegistrationReview: false,
              verificationRequestId: null,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );

    render(
      <SessionProvider>
        <ProtectedRouteGuard allowedRoles={["COMPANY"]} loginTrack="company">
          <div>Contenido Privado Empresa</div>
        </ProtectedRouteGuard>
      </SessionProvider>,
    );

    expect(
      await screen.findByText(/No tienes autorización para acceder/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Contenido Privado Empresa"),
    ).not.toBeInTheDocument();
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/route-denied?required=company"));
  });
});
