import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import CompanyTermsPage from "@/app/company-terms/page";
import { AuthRestartView } from "@/features/auth/components/auth-restart-view";
import { CompanyOnboardingView } from "@/features/auth/components/company-onboarding-view";
import { CompanyRegisterView } from "@/features/auth/components/company-register-view";
import { PublicWelcomeView } from "@/features/auth/components/public-welcome-view";
import { StudentSkillsView } from "@/features/auth/components/student-skills-view";
import { tabSessionStore } from "@/lib/auth";

const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => "/welcome",
}));

function mockJsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("M02-B3 Public Welcome, Recovery, Student Skills & Company Flows (PUB-01, AUTH-06..10)", () => {
  afterEach(() => {
    cleanup();
    pushMock.mockReset();
    vi.restoreAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it("renderiza PUB-01 (/welcome) con enlaces clave sin simular datos reales", () => {
    render(<PublicWelcomeView />);

    expect(
      screen.getByRole("heading", {
        name: /Empleo y pasantías para la comunidad UAM/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Encontrar oportunidades/i }),
    ).toHaveAttribute("href", "/register");
    expect(
      screen.getByRole("link", { name: /Registrar organización/i }),
    ).toHaveAttribute("href", "/company-terms");
  });

  it("valida AUTH-06 (AuthRestartView) recuperando flujo de forma segura sin exponer sesiones previas", () => {
    render(<AuthRestartView step="verification" />);

    expect(
      screen.getByRole("heading", {
        name: /Retoma la verificación de tu correo/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Aislamiento activo de sesión/i),
    ).toBeInTheDocument();
    expect(window.sessionStorage.length).toBe(0);
  });

  it("exige aceptación en AUTH-08 (/company-terms) y valida + envía AUTH-09 (/company-register) en estado PENDING", async () => {
    const { unmount } = render(<CompanyTermsPage />);

    fireEvent.click(
      screen.getByRole("button", { name: /Continuar al registro de empresa/i }),
    );
    expect(
      await screen.findByText(/Debes aceptar las condiciones institucionales/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(
      screen.getByRole("button", { name: /Continuar al registro de empresa/i }),
    );
    expect(pushMock).toHaveBeenCalledWith("/company-register?termsAccepted=true");
    unmount();

    let catalogRequests = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/auth/register/company/sectors") && ++catalogRequests === 1) {
        return mockJsonResponse(503, { success: false, message: "Error sintético" });
      }
      if (url.endsWith("/auth/register/company/sectors")) {
        return mockJsonResponse(200, { success: true, data: { version: 1, sectors: [
          { id: "administracion-publica", label: "Administración pública", scope: "company" },
          { id: "operaciones", label: "Operaciones", scope: "vacancy" },
        ] } });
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
            content: "Texto oficial del aviso.",
          },
        });
      }
      if (url.endsWith("/auth/register/company")) {
        expect(JSON.parse(String(init?.body))).toMatchObject({
          sector: "Administración pública",
          recruiterAcademicLevel: "BACHELOR_ENGINEERING",
          recruiterJobTitle: "Coordinadora de talento",
          corporatePhone: "+505 22550000",
        });
        return mockJsonResponse(201, {
          success: true,
          message: "ok",
          data: {
            user: {
              email: "talento@innovacion.com",
              approvalStatus: "PENDING",
              mustChangePassword: true,
            },
            company: {
              companyName: "Innovación S.A.",
              approvalStatus: "PENDING",
            },
          },
        });
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    });

    render(<CompanyRegisterView termsPreaccepted />);
    await screen.findByText("No se pudo cargar el catálogo de sectores.");
    expect(screen.getByRole("combobox", { name: "Sector económico" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Reintentar sectores" }));
    await screen.findByRole("option", { name: "Administración pública" });
    expect(screen.queryByRole("option", { name: "Operaciones" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("combobox", { name: "Sector económico" }), { target: { value: "Administración pública" } });

    // NIF inválido rechazado antes de pasar al paso 2
    fireEvent.change(screen.getByLabelText(/Nombre de la empresa/i), {
      target: { value: "Innovación S.A." },
    });
    fireEvent.change(screen.getByLabelText(/NIF \/ RUC/i), {
      target: { value: "123" },
    });
    fireEvent.change(screen.getByLabelText(/Descripción de la empresa/i), {
      target: {
        value: "Empresa dedicada al desarrollo de soluciones tecnológicas en Nicaragua.",
      },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Continuar a contacto y sede/i }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /RUC nicaragüense de 14 caracteres o un NIF con el formato ABC1234567-X/i,
    );

    fireEvent.change(screen.getByLabelText(/NIF \/ RUC/i), {
      target: { value: "ABC1234567-X" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Continuar a contacto y sede/i }),
    );

    const contactInput = await screen.findByLabelText(
      /Nombre del contacto responsable/i,
    );
    await screen.findByLabelText(/Acepto el Aviso de Privacidad/i);

    fireEvent.change(contactInput, {
      target: { value: "María Fernanda Solís" },
    });
    fireEvent.change(screen.getByLabelText(/Correo corporativo/i), {
      target: { value: "talento@innovacion.com" },
    });
    fireEvent.change(screen.getByLabelText(/Teléfono personal del reclutador/i), {
      target: { value: "88887777" },
    });
    fireEvent.change(screen.getByLabelText("Nivel académico"), {
      target: { value: "BACHELOR_ENGINEERING" },
    });
    fireEvent.change(screen.getByLabelText("Cargo del reclutador"), {
      target: { value: "Coordinadora de talento" },
    });
    fireEvent.change(screen.getByLabelText("Teléfono corporativo"), {
      target: { value: "+505 22550000" },
    });
    fireEvent.change(screen.getByLabelText(/Dirección exacta de oficina/i), {
      target: { value: "Km 5 Carretera a Masaya" },
    });
    fireEvent.click(screen.getByLabelText(/Acepto el Aviso de Privacidad/i));

    fireEvent.click(
      screen.getByRole("button", { name: /Enviar solicitud de empresa/i }),
    );

    expect(
      await screen.findByText(/Estado: Pendiente de aprobación/i),
    ).toBeInTheDocument();
  });

  it("valida mínimo 3 competencias en AUTH-07 (/student-skills) y guarda preferencias en backend", async () => {
    tabSessionStore.write("fake-valid-participant-jwt");

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/profile/student") && init?.method === "PUT") {
        const parsed = JSON.parse(String(init.body ?? "{}")) as {
          skills?: string[];
        };
        expect(parsed.skills).toEqual(["Flutter", "Python", "Clean Code"]);
        return mockJsonResponse(200, {
          success: true,
          message: "ok",
          data: { id: "st-1", skills: parsed.skills },
        });
      }
      if (url.endsWith("/profile/student/completion-animation-shown")) {
        return mockJsonResponse(200, {
          success: true,
          message: "ok",
          data: { shown: true },
        });
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    });

    render(<StudentSkillsView />);

    fireEvent.click(screen.getByRole("button", { name: "Flutter" }));
    fireEvent.click(screen.getByRole("button", { name: "Python" }));
    fireEvent.click(
      screen.getByRole("button", { name: /Guardar competencias y continuar/i }),
    );

    expect(
      await screen.findByText(/Selecciona al menos 3 competencias/i),
    ).toBeInTheDocument();

    fireEvent.change(
      screen.getByLabelText(/Agregar competencia personalizada/i),
      { target: { value: "Clean Code" } },
    );
    fireEvent.click(screen.getByRole("button", { name: /^Agregar$/i }));

    fireEvent.click(
      screen.getByRole("button", { name: /Guardar competencias y continuar/i }),
    );

    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith("/student-dashboard");
    });
  });

  it("carga y guarda perfil organizacional en AUTH-10 (/company-onboarding)", async () => {
    tabSessionStore.write("fake-valid-company-jwt");

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/auth/register/company/sectors")) {
        return mockJsonResponse(200, { success: true, data: { version: 1, sectors: [
          { id: "administracion-publica", label: "Administración pública", scope: "company" },
          { id: "operaciones", label: "Operaciones", scope: "vacancy" },
        ] } });
      }
      if (url.endsWith("/company/profile") && init?.method !== "PATCH") {
        return mockJsonResponse(200, {
          success: true,
          message: "ok",
          data: {
            id: "co-1",
            companyName: "Innovación S.A.",
            website: null,
            revision: 0,
            contactName: "María Solís",
            nif: "ABC1234567-X",
            sector: "Tecnología",
            phone: "+505 88887777",
            location: "Managua",
            officeAddress: "Km 5 Masaya",
            description: "Soluciones empresariales en Centroamérica.",
            approvalStatus: "APPROVED",
            profilePictureUrl: null,
            email: "talento@innovacion.com",
            memberSince: null,
          },
        });
      }
      if (url.endsWith("/company/profile") && init?.method === "PATCH") {
        expect(JSON.parse(String(init.body))).toEqual({ website: "https://ejemplo.invalid" });
        expect(new Headers(init.headers).get("X-Company-Profile-Revision")).toBe("0");
        return mockJsonResponse(200, {
          success: true,
          message: "ok",
          data: {
            id: "co-1",
            companyName: "Innovación S.A.",
            approvalStatus: "APPROVED",
          },
        });
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    });

    render(<CompanyOnboardingView />);

    const nameInput = await screen.findByLabelText(/Razón social/i);
    expect(nameInput).toHaveValue("Innovación S.A.");
    await screen.findByRole("option", { name: "Administración pública" });
    expect(screen.getByRole("combobox", { name: "Sector" })).toHaveValue("Tecnología");
    expect(nameInput).toHaveAttribute("readonly");
    fireEvent.change(screen.getByLabelText(/Sitio web/i), { target: { value: "https://ejemplo.invalid" } });

    fireEvent.click(
      screen.getByRole("button", { name: /Guardar y continuar al panel/i }),
    );

    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith("/company-dashboard");
    });
  });
});
