import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ForcePasswordView } from "@/features/auth/components/force-password-view";
import { ForgotPasswordView } from "@/features/auth/components/forgot-password-view";
import { ParticipantRegisterView } from "@/features/auth/components/participant-register-view";
import { CompanyRegisterView } from "@/features/auth/components/company-register-view";
import { SHARED_REVIEW_WARNING_TEXT } from "@/features/auth/components/shared-review-notice";
import { CompanySettingsPage } from "@/features/company/settings-page";
import { ParticipantSettingsPage } from "@/features/participant/settings-page";

const sessionState = vi.hoisted(() => ({
  status: "authenticated" as "authenticated" | "unauthenticated",
  sessionEpoch: 1,
  getSessionEpoch: () => 1,
  user: {
    id: "user-1",
    email: "demo-uam-campus-student@uamv.edu.ni",
    role: "STUDENT" as "STUDENT" | "COMPANY",
    approvalStatus: "APPROVED" as const,
    verified: true,
    emailVerified: true,
    canApply: true,
    mustChangePassword: false,
    requiresEmailVerification: false,
    requiresRegistrationReview: false,
    verificationRequestId: null,
    firstName: "Estudiante",
    lastName: "Compartido",
    sharedReviewAccount: true,
    profilePictureUrl: null,
  },
  terminationReason: null,
  terminationMessage: null,
  restoreError: null,
  isSigningOut: false,
  pendingAuthChallenge: null as
    | {
        kind: "password_change_required";
        transientToken: string;
        email: string;
        track: "company" | "participant";
        sharedReviewAccount?: boolean;
      }
    | null,
  signIn: vi.fn(),
  signOut: vi.fn(),
  refreshSession: vi.fn(),
  clearTerminationNotice: vi.fn(),
  setPendingReviewToken: vi.fn(),
  clearPendingAuthChallenge: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/student-account",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/features/auth/context/session-provider", () => ({
  useSession: () => sessionState,
  useOptionalSession: () => sessionState,
}));

function mockJson(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Sección 3 — Advertencias para cuentas compartidas de los jueces", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    sessionState.status = "authenticated";
    sessionState.user.role = "STUDENT";
    sessionState.user.email = "demo-uam-campus-student@uamv.edu.ni";
    sessionState.user.sharedReviewAccount = true;
    sessionState.pendingAuthChallenge = null;
  });

  it("muestra el aviso informativo en cuenta participante y configuración sin bloquear acciones", async () => {
    render(<ParticipantSettingsPage mode="account" />);
    expect(screen.getByText(SHARED_REVIEW_WARNING_TEXT)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Cerrar sesión/i })).toBeEnabled();
    cleanup();

    render(<ParticipantSettingsPage mode="settings" />);
    expect(screen.getByText(SHARED_REVIEW_WARNING_TEXT)).toBeInTheDocument();
    cleanup();

    sessionState.user.sharedReviewAccount = false;
    render(<ParticipantSettingsPage mode="account" />);
    expect(screen.queryByText(SHARED_REVIEW_WARNING_TEXT)).not.toBeInTheDocument();
  });

  it("muestra el aviso en configuración de empresa y cambio obligatorio cuando es cuenta compartida", async () => {
    sessionState.user.role = "COMPANY";
    sessionState.user.email = "demo-uam-campus-company@example.test";
    sessionState.user.sharedReviewAccount = true;

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      if (String(input).endsWith("/company/notification-preferences")) {
        return mockJson(200, {
          success: true,
          message: "ok",
          data: { newApplicants: true, jobApproval: true },
        });
      }
      throw new Error(`Unexpected URL: ${String(input)}`);
    });

    render(<CompanySettingsPage />);
    expect(screen.getByText(SHARED_REVIEW_WARNING_TEXT)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Verificar contraseña actual/i }),
    ).toBeEnabled();
    cleanup();

    sessionState.pendingAuthChallenge = {
      kind: "password_change_required",
      transientToken: "temp-jwt",
      email: "demo-uam-campus-company@example.test",
      track: "company",
      sharedReviewAccount: true,
    };
    render(<ForcePasswordView />);
    expect(screen.getByText(SHARED_REVIEW_WARNING_TEXT)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Actualizar contraseña definitiva/i }),
    ).toBeEnabled();
  });

  it("muestra el aviso en recuperación y registro bajo piloto sin revelar existencia ni prometer buzones inexistentes", async () => {
    sessionState.user.sharedReviewAccount = false;

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/auth/privacy-policy")) {
        return mockJson(200, {
          success: true,
          message: "ok",
          data: {
            status: "academic-pilot",
            registrationAvailable: true,
            version: "academic-pilot-2026-11",
            responsible: "Equipo UAM",
            contact: "bolsatrabajo@uamv.edu.ni",
            purpose: "Piloto",
            retention: "30 días",
            retentionDays: 30,
            content: "Piloto académico",
          },
        });
      }
      if (url.endsWith("/auth/register/company/sectors")) {
        return mockJson(200, {
          success: true,
          message: "ok",
          data: { version: 1, sectors: [{ id: "tech", label: "Tecnología", scope: "company" }] },
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    render(<ForgotPasswordView />);
    await waitFor(() => {
      expect(screen.getByText(SHARED_REVIEW_WARNING_TEXT)).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: /Enviar código OTP/i })).toBeEnabled();
    cleanup();

    render(<ParticipantRegisterView />);
    await waitFor(() => {
      expect(screen.getByText(SHARED_REVIEW_WARNING_TEXT)).toBeInTheDocument();
    });
    expect(
      screen.getByRole("button", { name: /Validar CIF y continuar/i }),
    ).toBeEnabled();
    cleanup();

    render(<CompanyRegisterView />);
    await waitFor(() => {
      expect(screen.getByText(SHARED_REVIEW_WARNING_TEXT)).toBeInTheDocument();
    });
    expect(
      screen.getByRole("button", { name: /Continuar a contacto y sede/i }),
    ).toBeEnabled();
  });
});
