import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ForgotPasswordView } from "@/features/auth/components/forgot-password-view";
import { ParticipantRegisterView } from "@/features/auth/components/participant-register-view";
import { ParticipantReviewStep } from "@/features/auth/components/participant-review-step";
import VerifyEmailPage from "@/app/verify-email/page";
import {
  INVALID_INSTITUTIONAL_EMAIL_MESSAGE,
  isInstitutionalParticipantEmail,
  isValidGeneralEmail,
  normalizeEmailInput,
} from "@/features/auth/utils/validation";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/register",
  useSearchParams: () => new URLSearchParams("requestId=req-t19-verify"),
}));

function mockJson(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("T19 Rollback · Correo institucional obligatorio @uamv.edu.ni en Next.js", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it("valida sintaxis general y exige dominio institucional exacto @uamv.edu.ni para participantes", () => {
    expect(isValidGeneralEmail("reclutamiento@empresa.com")).toBe(true);
    expect(isValidGeneralEmail("historico@gmail.com")).toBe(true);

    const institutionalValid = [
      "usuario@uamv.edu.ni",
      "  USUARIO@UAMV.EDU.NI  ",
      "  Ana.Lopez+uam@UAMV.EDU.NI  ",
      "egresado@uamv.edu.ni",
    ];
    for (const email of institutionalValid) {
      expect(isInstitutionalParticipantEmail(email), email).toBe(true);
    }
    expect(normalizeEmailInput("  Ana.Lopez+uam@UAMV.EDU.NI  ")).toBe(
      "ana.lopez+uam@uamv.edu.ni",
    );

    const nonInstitutionalOrInvalid = [
      "",
      "   ",
      "correo-invalido",
      "usuario@gmail.com",
      "usuario@outlook.com",
      "usuario@yahoo.com",
      "usuario@empresa.com",
      "usuario@uamv.edu.ni.ejemplo.com",
      "usuario@sub.uamv.edu.ni",
      "@uamv.edu.ni",
      "usuario@",
      "us..er@uamv.edu.ni",
      "user name@uamv.edu.ni",
      "<script>@uamv.edu.ni",
      `${"a".repeat(245)}@uamv.edu.ni`,
    ];
    for (const email of nonInstitutionalOrInvalid) {
      expect(isInstitutionalParticipantEmail(email), email).toBe(false);
    }
  });

  it("exige @uamv.edu.ni exacto y rechaza dominios externos y parecidos en STUDENT y ALUMNI", async () => {
    const sentBodies: Record<string, unknown>[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/auth/institutional-check")) {
        return mockJson(200, {
          success: true,
          message: "ok",
          data: { eligible: true, academicStatus: "STUDENT", mayRequestAlumniReview: false },
        });
      }
      if (url.endsWith("/auth/privacy-policy")) {
        return mockJson(200, {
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
      if (url.endsWith("/auth/register/student/personal-information")) {
        return mockJson(200, { success: true, data: { enabled: false } });
      }
      if (url.endsWith("/auth/register/student")) {
        sentBodies.push(JSON.parse(String(init?.body ?? "{}")));
        return mockJson(201, {
          success: true,
          message: "ok",
          data: { requiresEmailVerification: true, verificationRequestId: "req-1" },
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    render(<ParticipantRegisterView />);

    fireEvent.change(screen.getByLabelText(/Número de CIF institucional/i), {
      target: { value: "00123456" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Validar CIF y continuar/i }));

    const emailInput = await screen.findByLabelText(/Correo institucional/i);
    expect(screen.getByText(INVALID_INSTITUTIONAL_EMAIL_MESSAGE)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^Contraseña$/i), {
      target: { value: "UamConnect2026!" },
    });
    fireEvent.change(screen.getByLabelText(/^Confirmar contraseña$/i), {
      target: { value: "UamConnect2026!" },
    });
    fireEvent.click(await screen.findByLabelText(/Acepto el Aviso de Privacidad/i));

    for (const badEmail of [
      "usuario@gmail.com",
      "usuario@outlook.com",
      "usuario@empresa.com",
      "usuario@uamv.edu.ni.ejemplo.com",
      "usuario@sub.uamv.edu.ni",
    ]) {
      fireEvent.change(emailInput, { target: { value: badEmail } });
      fireEvent.click(screen.getByRole("button", { name: /Crear cuenta y enviar OTP/i }));
      expect(await screen.findByRole("alert")).toHaveTextContent(INVALID_INSTITUTIONAL_EMAIL_MESSAGE);
    }
    expect(sentBodies).toHaveLength(0);

    fireEvent.change(emailInput, { target: { value: "  ESTUDIANTE+2026@UAMV.EDU.NI  " } });
    fireEvent.click(screen.getByRole("button", { name: /Crear cuenta y enviar OTP/i }));

    await screen.findByLabelText(/Código de verificación/i);
    expect(sentBodies[0]?.email).toBe("estudiante+2026@uamv.edu.ni");
    expect(sentBodies[0]?.cif).toBe("00123456");
  });

  it("VerifyEmailPage, ParticipantReviewStep y ForgotPasswordView mantienen textos institucionales y recuperación histórica", async () => {
    const requests: Array<{ url: string; body: unknown }> = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      const body = init?.body ? JSON.parse(String(init.body)) : null;
      requests.push({ url, body });
      if (url.endsWith("/auth/email-verification/confirm")) {
        return mockJson(200, {
          success: true,
          message: "ok",
          data: { emailVerified: true, verified: true, approvalStatus: "APPROVED", canApply: true, reviewToken: "rev-tok" },
        });
      }
      if (url.endsWith("/auth/registration-review")) {
        return mockJson(200, {
          success: true,
          message: "ok",
          data: {
            cif: "00123456",
            firstName: "Ana",
            lastName: "Pérez",
            major: "Ingeniería en Sistemas de Información",
            gender: "Femenino",
            graduationYear: 2027,
            role: "STUDENT",
            email: "ana+uam@uamv.edu.ni",
            approvalStatus: "APPROVED",
          },
        });
      }
      if (url.endsWith("/auth/forgot-password")) {
        return mockJson(200, { success: true, message: "ok", data: { requested: true } });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    render(<VerifyEmailPage />);
    expect(screen.getByText("Confirma tu correo institucional")).toBeInTheDocument();
    cleanup();

    render(
      <ParticipantReviewStep
        reviewToken={null}
        directOutcome={{ completed: true, approvalStatus: "APPROVED", canApply: true }}
        onRestartRegistration={() => {}}
      />,
    );
    expect(screen.getByText(/correo institucional o CIF/i)).toBeInTheDocument();
    cleanup();

    render(<ForgotPasswordView />);
    fireEvent.change(screen.getByLabelText(/Correo electrónico registrado/i), {
      target: { value: "  Historica+UAM@OUTLOOK.com  " },
    });
    fireEvent.click(screen.getByRole("button", { name: /Enviar código OTP/i }));

    await screen.findByLabelText(/Código OTP de 6 dígitos/i);
    expect(requests.find((r) => r.url.endsWith("/auth/forgot-password"))?.body).toEqual({
      email: "historica+uam@outlook.com",
    });
  });
});
