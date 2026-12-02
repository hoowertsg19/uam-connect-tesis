import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ParticipantRegisterView } from "@/features/auth/components/participant-register-view";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => "/register",
}));

function mockJsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("M02-B1 Participant Registration & OTP Verification (AUTH-04 / AUTH-05)", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it("valida formato de CIF y muestra error accesible si no es elegible", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      if (String(input).endsWith("/auth/privacy-policy")) {
        return mockJsonResponse(200, {
          success: true,
          message: "ok",
          data: { status: "approved", registrationAvailable: true },
        });
      }
      return mockJsonResponse(200, {
        success: true,
        message: "ok",
        data: {
          eligible: false,
          academicStatus: null,
          mayRequestAlumniReview: false,
        },
      });
    });

    render(<ParticipantRegisterView />);

    const cifInput = screen.getByLabelText(/Número de CIF institucional/i);
    fireEvent.change(cifInput, { target: { value: "1234" } });
    fireEvent.click(
      screen.getByRole("button", { name: /Validar CIF y continuar/i }),
    );

    expect(
      await screen.findByText(/debe contener exactamente 8 dígitos/i),
    ).toBeInTheDocument();
    expect(
      fetchSpy.mock.calls.some(([url]) =>
        String(url).endsWith("/auth/institutional-check"),
      ),
    ).toBe(false);

    fireEvent.change(cifInput, { target: { value: "99998888" } });
    fireEvent.click(
      screen.getByRole("button", { name: /Validar CIF y continuar/i }),
    );

    expect(
      await screen.findByText(/no figura en el padrón habilitado/i),
    ).toBeInTheDocument();
  });

  it("completa el recorrido de estudiante UAM, rechaza correo no institucional, acepta @uamv.edu.ni y maneja OTP incorrecto + reenvío + revisión final", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input, init) => {
        const url = String(input);
        if (url.endsWith("/auth/institutional-check")) {
          return mockJsonResponse(200, {
            success: true,
            message: "ok",
            data: {
              eligible: true,
              academicStatus: "STUDENT",
              mayRequestAlumniReview: false,
            },
          });
        }
        if (url.endsWith("/auth/privacy-policy")) {
          return mockJsonResponse(200, {
            success: true,
            message: "ok",
            data: {
              status: "approved",
              registrationAvailable: true,
              version: "v2026-pilot",
              responsible: "UAM",
              contact: "privacidad@uamv.edu.ni",
              purpose: "Vinculación laboral",
              retention: "365 días",
              retentionDays: 365,
              content: "Texto oficial del aviso de privacidad.",
            },
          });
        }
        if (url.endsWith("/auth/register/student")) {
          return mockJsonResponse(201, {
            success: true,
            message: "ok",
            data: {
              requiresEmailVerification: true,
              verificationRequestId: "req-101",
              personalInformationStatus: "DEFERRED",
            },
          });
        }
        if (url.endsWith("/auth/register/student/personal-information")) {
          return mockJsonResponse(200, { success: true, data: { enabled: true,
            purposes: { ethnicity: "Finalidad ficticia de prueba.", disability: null } } });
        }
        if (url.endsWith("/auth/email-verification/confirm")) {
          const parsed = JSON.parse(String(init?.body ?? "{}")) as {
            code?: string;
          };
          if (parsed.code === "000000") {
            return mockJsonResponse(400, {
              success: false,
              message: "El código ingresado es incorrecto.",
              code: "INVALID_CODE",
            });
          }
          return mockJsonResponse(200, {
            success: true,
            message: "ok",
            data: {
              verified: true,
              emailVerified: true,
              approvalStatus: "APPROVED",
              canApply: true,
              reviewToken: "ephemeral-review-token-xyz",
            },
          });
        }
        if (url.endsWith("/auth/email-verification/request")) {
          return mockJsonResponse(200, {
            success: true,
            message: "ok",
            data: { requestId: "req-102" },
          });
        }
        if (url.endsWith("/auth/registration-review") && init?.method !== "PUT") {
          expect(init?.headers).toBeDefined();
          return mockJsonResponse(200, {
            success: true,
            message: "ok",
            data: {
              cif: "24010025",
              firstName: "Ana María",
              lastName: "López Pérez",
              major: "Ingeniería en Sistemas de Información",
              gender: "Femenino",
              graduationYear: 2027,
              role: "STUDENT",
              email: "ana.lopez@uamv.edu.ni",
              approvalStatus: "APPROVED",
            },
          });
        }
        if (url.endsWith("/auth/registration-review") && init?.method === "PUT") {
          return mockJsonResponse(200, {
            success: true,
            message: "ok",
            data: {
              completed: true,
              approvalStatus: "APPROVED",
              canApply: true,
            },
          });
        }
        throw new Error(`Unexpected fetch URL: ${url}`);
      });

    render(<ParticipantRegisterView />);

    // Paso 1: CIF válido
    fireEvent.change(screen.getByLabelText(/Número de CIF institucional/i), {
      target: { value: "24010025" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Validar CIF y continuar/i }),
    );

    // Paso 2: Rechazar correo no institucional y aceptar correo institucional @uamv.edu.ni para STUDENT
    const emailInput = await screen.findByLabelText(/Correo institucional/i);
    expect(
      await screen.findByLabelText(/Acepto el Aviso de Privacidad/i),
    ).toBeInTheDocument();

    fireEvent.change(emailInput, { target: { value: "ana.lopez@gmail.com" } });
    fireEvent.change(screen.getByLabelText(/^Contraseña$/i), {
      target: { value: "UamConnect2026!" },
    });
    fireEvent.change(screen.getByLabelText(/^Confirmar contraseña$/i), {
      target: { value: "UamConnect2026!" },
    });
    fireEvent.click(screen.getByLabelText(/Acepto el Aviso de Privacidad/i));
    fireEvent.click(
      screen.getByRole("button", { name: /Crear cuenta y enviar OTP/i }),
    );

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent(/Debes utilizar tu correo institucional @uamv\.edu\.ni/i);

    // Corregir a correo institucional con alias + y mayúsculas y enviar
    fireEvent.change(emailInput, {
      target: { value: "  Ana.Lopez+uam@UAMV.EDU.NI " },
    });
    const ethnicity = await screen.findByLabelText(/^Etnicidad$/i);
    fireEvent.change(ethnicity, { target: { value: "DECLARED" } });
    fireEvent.change(screen.getByLabelText(/^Etnicidad declarada$/i), { target: { value: "Etnicidad QA" } });
    expect(screen.getByText(/Finalidad ficticia de prueba/)).toBeInTheDocument();
    const disability = screen.getByLabelText(/^Discapacidad$/i);
    expect(disability).not.toHaveTextContent("Deseo declarar");
    fireEvent.change(disability, { target: { value: "DECLINED" } });
    fireEvent.click(
      screen.getByRole("button", { name: /Crear cuenta y enviar OTP/i }),
    );

    // Paso 3: OTP incorrecto -> reenviar -> OTP correcto
    const otpInput = await screen.findByLabelText(/Código de verificación/i);
    expect(screen.getByText(/Parte de la información opcional quedó pendiente/)).toBeInTheDocument();
    const call = fetchSpy.mock.calls.find(([url]) => String(url).endsWith("/auth/register/student"));
    const sentBody = JSON.parse(String(call?.[1]?.body));
    expect(sentBody.email).toBe("ana.lopez+uam@uamv.edu.ni");
    expect(sentBody.personalInformation).toEqual({
      ethnicity: { state: "DECLARED", value: "Etnicidad QA" }, disability: { state: "DECLINED" },
    });
    expect(screen.queryByDisplayValue("Etnicidad QA")).not.toBeInTheDocument();
    fireEvent.change(otpInput, { target: { value: "000000" } });
    fireEvent.click(
      screen.getByRole("button", { name: /Confirmar correo y continuar/i }),
    );

    expect(
      await screen.findByText(/código ingresado es incorrecto/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Reenviar código/i }));
    expect(
      await screen.findByText(/Enviamos un nuevo código/i),
    ).toBeInTheDocument();

    fireEvent.change(otpInput, { target: { value: "123456" } });
    fireEvent.click(
      screen.getByRole("button", { name: /Confirmar correo y continuar/i }),
    );

    // Paso 4: Revisión precargada -> Confirmar
    const firstNameInput = await screen.findByLabelText(/Nombres/i);
    expect(firstNameInput).toHaveValue("Ana María");
    expect(screen.getByLabelText(/Apellidos/i)).toHaveValue("López Pérez");

    fireEvent.click(
      screen.getByRole("button", { name: /Confirmar datos y finalizar/i }),
    );

    expect(
      await screen.findByText(/Cuenta verificada y aprobada/i),
    ).toBeInTheDocument();

    // Asegurar que ningún reviewToken o contraseña se guardó en storage
    expect(window.sessionStorage.length).toBe(0);
    expect(window.localStorage.length).toBe(0);
    expect(fetchSpy).toHaveBeenCalled();
  });

  it("permite solicitud excepcional de egresado (ALUMNI) y muestra resultado pendiente", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/auth/institutional-check")) {
        return mockJsonResponse(200, {
          success: true,
          message: "ok",
          data: {
            eligible: false,
            academicStatus: null,
            mayRequestAlumniReview: true,
          },
        });
      }
      if (url.endsWith("/auth/privacy-policy")) {
        return mockJsonResponse(200, {
          success: true,
          message: "ok",
          data: {
            status: "approved",
            registrationAvailable: true,
            version: "v2026-pilot",
            responsible: "UAM",
            contact: "privacidad@uamv.edu.ni",
            purpose: "Vinculación laboral",
            retention: "365 días",
            retentionDays: 365,
            content: "Aviso oficial.",
          },
        });
      }
      if (url.endsWith("/auth/register/student")) {
        return mockJsonResponse(201, {
          success: true,
          message: "ok",
          data: {
            requiresEmailVerification: true,
            verificationRequestId: "req-alumni-1",
          },
        });
      }
      if (url.endsWith("/auth/email-verification/confirm")) {
        return mockJsonResponse(200, {
          success: true,
          message: "ok",
          data: {
            verified: true,
            emailVerified: true,
            approvalStatus: "PENDING",
            canApply: false,
            reviewToken: null,
          },
        });
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    });

    render(<ParticipantRegisterView />);

    fireEvent.change(screen.getByLabelText(/Número de CIF institucional/i), {
      target: { value: "18020999" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Validar CIF y continuar/i }),
    );

    const alumniButton = await screen.findByRole("button", {
      name: /Solicitar registro como egresado/i,
    });
    fireEvent.click(alumniButton);

    await screen.findByLabelText(/Acepto el Aviso de Privacidad/i);

    fireEvent.change(screen.getByLabelText(/^Nombres$/i), {
      target: { value: "Carlos Eduardo" },
    });
    fireEvent.change(screen.getByLabelText(/^Apellidos$/i), {
      target: { value: "Rivas" },
    });
    fireEvent.change(screen.getByLabelText(/Carrera de egreso UAM/i), {
      target: { value: "Ingeniería Industrial" },
    });
    fireEvent.change(screen.getByLabelText(/Correo institucional/i), {
      target: { value: "carlos.rivas@correo.com" },
    });
    fireEvent.change(screen.getByLabelText(/^Contraseña$/i), {
      target: { value: "AlumniPass2026!" },
    });
    fireEvent.change(screen.getByLabelText(/^Confirmar contraseña$/i), {
      target: { value: "AlumniPass2026!" },
    });
    fireEvent.click(screen.getByLabelText(/Acepto el Aviso de Privacidad/i));
    fireEvent.click(
      screen.getByRole("button", { name: /Crear cuenta y enviar OTP/i }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Debes utilizar tu correo institucional @uamv\.edu\.ni/i,
    );

    fireEvent.change(screen.getByLabelText(/Correo institucional/i), {
      target: { value: "carlos.rivas@uamv.edu.ni" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Crear cuenta y enviar OTP/i }),
    );

    const otpInput = await screen.findByLabelText(/Código de verificación/i);
    fireEvent.change(otpInput, { target: { value: "654321" } });
    fireEvent.click(
      screen.getByRole("button", { name: /Confirmar correo y continuar/i }),
    );

    await waitFor(() => {
      expect(
        screen.getByText(/pendiente de aprobación institucional/i),
      ).toBeInTheDocument();
    });
  });
});
