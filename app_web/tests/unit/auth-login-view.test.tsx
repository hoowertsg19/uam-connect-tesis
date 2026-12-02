import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AuthLoginView } from "@/features/auth/components/auth-login-view";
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

function makeTestJwt(role: Role): string {
  const h = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const p = btoa(
    JSON.stringify({
      userId: "user-1",
      role,
      authVersion: 0,
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
  );
  return `${h}.${p}.sig`;
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("AUTH-02 y AUTH-03 — Formularios de acceso y estados reales", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    window.localStorage.clear();
    window.name = "";
    mockReplace.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it.each([
    ["participant", "/login"],
    ["company", "/company-login"],
  ] as const)("protege el formulario de %s antes de hidratar", (track, action) => {
    const container = document.createElement("div");
    container.innerHTML = renderToString(
      <SessionProvider><AuthLoginView track={track} /></SessionProvider>,
    );
    const form = container.querySelector("form")!;
    expect(form).toHaveAttribute("method", "post");
    expect(form).toHaveAttribute("action", action);
    expect(form.querySelector('input[name="email"]')).toBeDisabled();
    expect(form.querySelector('input[name="password"]')).toBeDisabled();
    expect(form.querySelector('button[type="submit"]')).toBeDisabled();
    expect([...new FormData(form).keys()]).toEqual([]);
  });

  it("envía CIF textual con ceros iniciales, valida formato y conserva el acceso por correo", async () => {
    vi.stubEnv("NEXT_PUBLIC_PARTICIPANT_CIF_LOGIN", "true");
    const user = userEvent.setup();
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async () =>
      jsonResponse(401, { success: false, data: null, message: "Credenciales inválidas." }),
    );
    const sentBody = (index: number) => JSON.parse(String(fetchMock.mock.calls[index]?.[1]?.body));
    vi.stubGlobal("fetch", fetchMock);
    render(<SessionProvider><AuthLoginView track="participant" /></SessionProvider>);

    const cif = screen.getByLabelText("CIF");
    expect(cif).toHaveAttribute("type", "text");
    expect(cif).toHaveAttribute("inputmode", "numeric");
    await user.type(cif, "112233");
    await user.type(screen.getByLabelText("Contraseña"), "Password123!");
    await user.click(screen.getByRole("button", { name: "Iniciar sesión" }));
    expect(screen.getByText("Ingresa tu CIF de ocho dígitos.")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.clear(cif);
    await user.type(cif, "00112233");
    await user.click(screen.getByRole("button", { name: "Iniciar sesión" }));
    await screen.findByText("Credenciales inválidas.");
    expect(sentBody(0)).toEqual({ cif: "00112233", password: "Password123!", portalTrack: "participant" });
    await user.click(screen.getByRole("button", { name: "Usar correo electrónico" }));
    const email = screen.getByLabelText("Correo electrónico");
    expect(email).toHaveFocus();
    expect(email).toHaveValue("");
    await user.type(email, "participant@example.invalid");
    await user.click(screen.getByRole("button", { name: "Iniciar sesión" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(sentBody(1)).toEqual({ email: "participant@example.invalid", password: "Password123!", portalTrack: "participant" });
  });

  it("renderiza AUTH-02 (participante) y alterna la visibilidad de la contraseña", async () => {
    const user = userEvent.setup();
    render(
      <SessionProvider>
        <AuthLoginView track="participant" />
      </SessionProvider>,
    );

    expect(
      screen.getByRole("heading", { level: 1, name: "Inicia sesión en UAM Connect" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Acceso para estudiantes y egresados de la UAM.")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "¿Olvidaste tu contraseña?" }),
    ).toHaveAttribute("href", "/forgot-password");
    expect(
      screen.getByRole("link", { name: "Regístrate." }),
    ).toHaveAttribute("href", "/register");

    const passwordInput = screen.getByLabelText("Contraseña");
    expect(passwordInput).toHaveAttribute("type", "password");

    const toggleButton = screen.getByRole("button", {
      name: "Mostrar contraseña",
    });
    expect(toggleButton).toHaveAttribute("aria-pressed", "false");

    await user.click(toggleButton);
    expect(passwordInput).toHaveAttribute("type", "text");
    expect(
      screen.getByRole("button", { name: "Mostrar contraseña" }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("renderiza AUTH-03 (empresa) con el logotipo institucional y el acceso al registro empresarial", () => {
    vi.stubEnv("NEXT_PUBLIC_PARTICIPANT_CIF_LOGIN", "true");
    const { container } = render(
      <SessionProvider>
        <AuthLoginView track="company" />
      </SessionProvider>,
    );

    expect(screen.getByText("ESPACIO EMPRESA")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Inicia sesión en UAM Connect" })).toBeInTheDocument();
    expect(screen.getByLabelText("Correo electrónico")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /usar cif/i })).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: "Solicita el registro.",
      }),
    ).toHaveAttribute("href", "/company-register");
    const homeLink = screen.getByRole("link", { name: "UAM Connect — Inicio" });
    expect(homeLink).toHaveAttribute("href", "/");
    expect(homeLink.querySelector("img")).toHaveAttribute("src", "/assets/logos/uamconnect.png");
    expect(
      Array.from(container.querySelectorAll("img")).some(
        (img) => decodeURIComponent(img.getAttribute("src") ?? "").includes("/assets/empresa/reclutador.png"),
      ),
    ).toBe(true);
  });

  it("valida campos requeridos y formato de correo sin enviar solicitudes al backend", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    render(
      <SessionProvider>
        <AuthLoginView track="participant" />
      </SessionProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Iniciar sesión" }));

    expect(screen.getByText("Ingresa tu correo electrónico.")).toBeInTheDocument();
    expect(screen.getByText("Ingresa tu contraseña.")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText("Correo electrónico"), "correo-invalido");
    await user.type(screen.getByLabelText("Contraseña"), "Pass123!");
    await user.click(screen.getByRole("button", { name: "Iniciar sesión" }));

    expect(
      screen.getByText("Ingresa un correo electrónico con formato válido."),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(["correo", "CIF"])("completa el login participante por %s y redirige al panel", async (mode) => {
    if (mode === "CIF") vi.stubEnv("NEXT_PUBLIC_PARTICIPANT_CIF_LOGIN", "true");
    const user = userEvent.setup();
    const token = makeTestJwt("STUDENT");

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse(200, {
          success: true,
          message: "Login exitoso.",
          data: {
            token,
            requiresEmailVerification: false,
            verificationRequestId: null,
            requiresRegistrationReview: false,
            mustChangePassword: false,
            user: {
              id: "stu-100",
              email: "sofia.lopez@uamv.edu.ni",
              role: "STUDENT",
              approvalStatus: "APPROVED",
              verified: true,
              emailVerified: true,
              canApply: true,
              profilePictureUrl: null,
              firstName: "Sofía",
              lastName: "López",
            },
          },
        }),
      ),
    );

    render(
      <SessionProvider>
        <AuthLoginView track="participant" />
      </SessionProvider>,
    );

    await user.type(
      screen.getByLabelText(mode === "CIF" ? "CIF" : "Correo electrónico"),
      mode === "CIF" ? "00112233" : "sofia.lopez@uamv.edu.ni",
    );
    await user.type(screen.getByLabelText("Contraseña"), "Password123!");
    await user.click(screen.getByRole("button", { name: "Iniciar sesión" }));

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/student-dashboard");
    });
    expect(tabSessionStore.read()).toBe(token);
  });

  it("rechaza cuenta de otro portal antes de guardar sesión", async () => {
    const user = userEvent.setup();
    const token = makeTestJwt("COMPANY");

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse(200, {
          success: true,
          message: "Login exitoso.",
          data: {
            token,
            requiresEmailVerification: false,
            verificationRequestId: null,
            requiresRegistrationReview: false,
            mustChangePassword: false,
            user: {
              id: "comp-9",
              email: "rrhh@aliada.ni",
              role: "COMPANY",
              approvalStatus: "APPROVED",
              verified: true,
              emailVerified: true,
              canApply: false,
              profilePictureUrl: null,
              firstName: null,
              lastName: null,
            },
          },
        }),
      ),
    );

    render(
      <SessionProvider>
        <AuthLoginView track="participant" />
      </SessionProvider>,
    );

    await user.type(screen.getByLabelText("Correo electrónico"), "rrhh@aliada.ni");
    await user.type(screen.getByLabelText("Contraseña"), "Password123!");
    await user.click(screen.getByRole("button", { name: "Iniciar sesión" }));

    expect(
      await screen.findByText("Esta cuenta no corresponde al portal de estudiantes."),
    ).toBeInTheDocument();
    expect(tabSessionStore.read()).toBeNull();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("muestra errores reales de credenciales inválidas (401) y empresa pendiente (403)", async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(401, {
          success: false,
          data: null,
          message: "Credenciales inválidas.",
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse(403, {
          success: false,
          data: null,
          message:
            "Tu cuenta de empresa está pendiente de aprobación. Recibirás un correo cuando sea procesada.",
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <SessionProvider>
        <AuthLoginView track="company" />
      </SessionProvider>,
    );

    await user.type(
      screen.getByLabelText("Correo electrónico"),
      "pendiente@empresa.ni",
    );
    await user.type(screen.getByLabelText("Contraseña"), "MalaClave1!");
    await user.click(screen.getByRole("button", { name: "Iniciar sesión" }));

    expect(await screen.findByText("Credenciales inválidas.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Iniciar sesión" }));
    expect(
      await screen.findByText(
        "Tu cuenta de empresa está pendiente de aprobación. Recibirás un correo cuando sea procesada.",
      ),
    ).toBeInTheDocument();
    expect(tabSessionStore.read()).toBeNull();
  });

  it("bloquea acceso al dashboard cuando mustChangePassword es true y maneja cuenta deshabilitada", async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(200, {
          success: true,
          message: "Login exitoso. Debes cambiar tu contraseña antes de continuar.",
          data: {
            token: makeTestJwt("COMPANY"),
            requiresEmailVerification: false,
            verificationRequestId: null,
            requiresRegistrationReview: false,
            mustChangePassword: true,
            user: {
              id: "comp-temp",
              email: "temporal@empresa.ni",
              role: "COMPANY",
              approvalStatus: "APPROVED",
              verified: true,
              emailVerified: true,
              canApply: false,
              profilePictureUrl: null,
              firstName: null,
              lastName: null,
            },
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse(200, {
          success: true,
          message: "Login exitoso.",
          data: {
            token: makeTestJwt("STUDENT"),
            requiresEmailVerification: false,
            verificationRequestId: null,
            requiresRegistrationReview: false,
            mustChangePassword: false,
            user: {
              id: "stu-disabled",
              email: "inhabilitado@uamv.edu.ni",
              role: "STUDENT",
              approvalStatus: "REJECTED",
              verified: false,
              emailVerified: true,
              canApply: false,
              profilePictureUrl: null,
              firstName: "Carlos",
              lastName: "Ruiz",
            },
          },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const { unmount } = render(
      <SessionProvider>
        <AuthLoginView track="company" />
      </SessionProvider>,
    );

    await user.type(
      screen.getByLabelText("Correo electrónico"),
      "temporal@empresa.ni",
    );
    await user.type(screen.getByLabelText("Contraseña"), "TempPass1!");
    await user.click(screen.getByRole("button", { name: "Iniciar sesión" }));

    expect(
      await screen.findByText(/Debes cambiar tu contraseña temporal antes de continuar/i),
    ).toBeInTheDocument();
    expect(tabSessionStore.read()).toBeNull();
    unmount();

    render(
      <SessionProvider>
        <AuthLoginView track="participant" />
      </SessionProvider>,
    );

    await user.type(
      screen.getByLabelText("Correo electrónico"),
      "inhabilitado@uamv.edu.ni",
    );
    await user.type(screen.getByLabelText("Contraseña"), "Pass123!");
    await user.click(screen.getByRole("button", { name: "Iniciar sesión" }));

    expect(
      await screen.findByText(/Tu cuenta está deshabilitada o fue rechazada/i),
    ).toBeInTheDocument();
    expect(tabSessionStore.read()).toBeNull();
  });

  it("maneja error de red y respuesta inesperada del servidor de forma segura", async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(
        jsonResponse(200, {
          success: true,
          message: "OK",
          data: { inesperado: true },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <SessionProvider>
        <AuthLoginView track="participant" />
      </SessionProvider>,
    );

    await user.type(screen.getByLabelText("Correo electrónico"), "ana@uamv.edu.ni");
    await user.type(screen.getByLabelText("Contraseña"), "Pass123!");
    await user.click(screen.getByRole("button", { name: "Iniciar sesión" }));

    expect(
      await screen.findByText(/No se pudo conectar con el servidor de UAM Connect/i),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Iniciar sesión" }));
    expect(
      await screen.findByText(/La respuesta de inicio de sesión no es válida/i),
    ).toBeInTheDocument();
  });
});
