import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AuthLoginView } from "@/features/auth/components/auth-login-view";
import { ForcePasswordView } from "@/features/auth/components/force-password-view";
import { ForgotPasswordView } from "@/features/auth/components/forgot-password-view";
import { SessionProvider } from "@/features/auth/context/session-provider";
import { tabSessionStore } from "@/lib/auth";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => "/forgot-password",
  useSearchParams: () => new URLSearchParams(),
}));

function mockJsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("M02-B2 Recuperación de contraseña y cambio obligatorio", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it("completa recuperación de contraseña con OTP inválido bloqueado y nueva clave válida sin persistir secretos", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/auth/forgot-password")) {
        return mockJsonResponse(200, {
          success: true,
          message: "ok",
          data: { requested: true },
        });
      }
      if (url.endsWith("/auth/verify-otp")) {
        const parsed = JSON.parse(String(init?.body ?? "{}")) as {
          otp?: string;
        };
        if (parsed.otp === "111111") {
          return mockJsonResponse(400, {
            success: false,
            message: "Código OTP inválido o expirado.",
            code: "INVALID_OTP",
          });
        }
        return mockJsonResponse(200, {
          success: true,
          message: "ok",
          data: { valid: true },
        });
      }
      if (url.endsWith("/auth/reset-password")) {
        const parsed = JSON.parse(String(init?.body ?? "{}")) as {
          token?: string;
          newPassword?: string;
        };
        expect(parsed.token).toBe("246810");
        expect(parsed.newPassword).toBe("NuevaClave2026!");
        return mockJsonResponse(200, {
          success: true,
          message: "ok",
          data: { updated: true },
        });
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    });

    render(<ForgotPasswordView />);

    fireEvent.change(screen.getByLabelText(/Correo electrónico registrado/i), {
      target: { value: "ana.lopez@uamv.edu.ni" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Enviar código OTP/i }));

    const otpInput = await screen.findByLabelText(/Código OTP de 6 dígitos/i);
    fireEvent.change(otpInput, { target: { value: "111111" } });
    fireEvent.click(screen.getByRole("button", { name: /Verificar código/i }));

    expect(
      await screen.findByText(/Código OTP inválido o expirado/i),
    ).toBeInTheDocument();

    fireEvent.change(otpInput, { target: { value: "246810" } });
    fireEvent.click(screen.getByRole("button", { name: /Verificar código/i }));

    const newPwd = await screen.findByLabelText(/^Nueva contraseña$/i);
    fireEvent.change(newPwd, { target: { value: "debil" } });
    fireEvent.change(screen.getByLabelText(/^Confirmar nueva contraseña$/i), {
      target: { value: "debil" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Guardar nueva contraseña/i }),
    );

    expect(
      await screen.findByText(/al menos 1 mayúscula, 1 número y 1 símbolo/i),
    ).toBeInTheDocument();

    fireEvent.change(newPwd, { target: { value: "NuevaClave2026!" } });
    fireEvent.change(screen.getByLabelText(/^Confirmar nueva contraseña$/i), {
      target: { value: "NuevaClave2026!" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Guardar nueva contraseña/i }),
    );

    expect(
      await screen.findByText(/Tu contraseña ha sido actualizada/i),
    ).toBeInTheDocument();
    expect(window.sessionStorage.length).toBe(0);
    expect(window.localStorage.length).toBe(0);
  });

  it("muestra recuperación segura en /force-password-change sin sesión temporal y ejecuta PATCH /auth/change-password tras login con mustChangePassword", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input, init) => {
        const url = String(input);
        if (url.endsWith("/api/session/login")) {
          return mockJsonResponse(200, {
            success: true,
            message: "ok",
            data: {
              token: "transient-temp-token-company",
              requiresEmailVerification: false,
              verificationRequestId: null,
              requiresRegistrationReview: false,
              mustChangePassword: true,
              user: {
                id: "company-user-1",
                email: "talento@empresa.com",
                role: "COMPANY",
                approvalStatus: "APPROVED",
                verified: true,
                emailVerified: true,
                canApply: false,
                profilePictureUrl: null,
                firstName: "Empresa",
                lastName: "Aliada",
              },
            },
          });
        }
        if (url.endsWith("/auth/change-password")) {
          const authHeader = new Headers(init?.headers).get("Authorization");
          expect(authHeader).toBe("Bearer transient-temp-token-company");
          return mockJsonResponse(200, {
            success: true,
            message: "ok",
            data: { requiresLogin: true },
          });
        }
        throw new Error(`Unexpected fetch URL: ${url}`);
      });

    // Primero probar acceso directo sin desafío activo
    const { unmount } = render(
      <SessionProvider>
        <ForcePasswordView />
      </SessionProvider>,
    );
    expect(
      await screen.findByText(/No hay un cambio de contraseña temporal activo/i),
    ).toBeInTheDocument();
    unmount();

    // Flujo completo desde login empresa -> CTA -> ForcePasswordView usando token en memoria
    render(
      <SessionProvider>
        <AuthLoginView track="company" />
        <ForcePasswordView />
      </SessionProvider>,
    );

    fireEvent.change(screen.getByLabelText(/Correo electrónico/i), {
      target: { value: "talento@empresa.com" },
    });
    fireEvent.change(screen.getByLabelText(/^Contraseña$/i), {
      target: { value: "TempPass123!" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Iniciar sesión/i }));

    expect(
      await screen.findByRole("link", {
        name: /Actualizar contraseña temporal/i,
      }),
    ).toBeInTheDocument();
    expect(tabSessionStore.read()).toBeNull();

    fireEvent.change(screen.getByLabelText(/^Nueva contraseña definitiva$/i), {
      target: { value: "EmpresaSegura2026!" },
    });
    fireEvent.change(screen.getByLabelText(/^Confirmar nueva contraseña$/i), {
      target: { value: "EmpresaSegura2026!" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Actualizar contraseña definitiva/i }),
    );

    const confirmDialogBtn = await screen.findByRole("button", {
      name: /Confirmar y actualizar/i,
    });
    fireEvent.click(confirmDialogBtn);

    await waitFor(() => {
      expect(
        screen.getByText(/Actualización completada con éxito/i),
      ).toBeInTheDocument();
    });
    expect(tabSessionStore.read()).toBeNull();
    expect(fetchSpy).toHaveBeenCalled();
  });
});
