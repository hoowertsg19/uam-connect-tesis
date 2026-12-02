import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CompanyLayout } from "@/components/layout/company-layout";
import { CompanyApplicantDetailView, CompanyJobApplicantsView } from "@/features/company/applicants-views";
import { CompanyDashboardActivity } from "@/features/company/dashboard-activity";
import { CompanyDashboardPage } from "@/features/company/dashboard-page";
import { CompanyNotificationsPage } from "@/features/company/notifications-page";
import { CompanyProfilePage } from "@/features/company/profile-page";
import { CompanyNotificationsProvider } from "@/features/company/notifications-provider";
import { useCompanySessionGuard } from "@/features/company/session-guard";
import { VacancyFormWorkspace } from "@/features/company/vacancies/vacancy-form-workspace";
import { VacancyPreview } from "@/features/company/vacancies/vacancy-preview";
import { createEmptyVacancyForm } from "@/features/company/vacancies/types";
import { tabSessionStore } from "@/lib/auth/tab-session-store";

const pushMock = vi.hoisted(() => vi.fn());
const replaceMock = vi.hoisted(() => vi.fn());
const searchQuery = vi.hoisted(() => ({ value: "" }));

const mockSessionState = vi.hoisted(() => ({
  status: "authenticated" as "authenticated" | "unauthenticated" | "restoring",
  sessionEpoch: 1,
  user: {
    id: "company-user-1",
    email: "rrhh@empresa.com",
    role: "COMPANY" as "COMPANY" | "STUDENT",
    approvalStatus: "APPROVED" as "APPROVED" | "PENDING" | "REJECTED",
    verified: true,
    emailVerified: true,
    canApply: false,
    mustChangePassword: false,
    requiresEmailVerification: false,
    requiresRegistrationReview: false,
    verificationRequestId: null,
    firstName: "Empresa",
    lastName: "Aliada",
    profilePictureUrl: null,
  },
  terminationReason: null,
  terminationMessage: null,
  restoreError: null,
  isSigningOut: false,
  pendingAuthChallenge: null,
  signIn: vi.fn(),
  signOut: vi.fn(),
  refreshSession: vi.fn(),
  clearTerminationNotice: vi.fn(),
  setPendingReviewToken: vi.fn(),
  clearPendingAuthChallenge: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock }),
  usePathname: () => "/company-dashboard",
  useSearchParams: () => new URLSearchParams(searchQuery.value),
}));

vi.mock("@/features/auth/context/session-provider", () => ({
  useSession: () => mockSessionState,
  useOptionalSession: () => mockSessionState,
}));

describe("M06 — Flujos UI empresariales y aislamiento M01–M05", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    pushMock.mockReset();
    replaceMock.mockReset();
    searchQuery.value = "";
    tabSessionStore.clear();
    mockSessionState.status = "authenticated";
    mockSessionState.sessionEpoch = 1;
    mockSessionState.user.id = "company-user-1";
    mockSessionState.user.role = "COMPANY";
    mockSessionState.user.approvalStatus = "APPROVED";
  });


  it("T15 protege identidad, cancela el borrador y exige recargar tras un conflicto", async () => {
    tabSessionStore.write("company-jwt-epoch-1");
    const saved = {
      id: "profile-qa", companyName: "Empresa QA", contactName: "Contacto QA",
      nif: "QA-RUC", approvalStatus: "APPROVED", sector: "Construccion e Ingenieria",
      phone: "88887777", location: "Managua", officeAddress: "", description: "Perfil vigente",
      email: "fixture@example.invalid", memberSince: null, profilePictureUrl: null, website: null,
      metrics: { followers: 0, activeVacancies: 0, publishedVacancies: 0 }, revision: 0,
    };
    let gets = 0;
    const mutations: unknown[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/auth/register/company/sectors")) {
        return Response.json({ success: true, data: { version: 1, sectors: [
          { id: "salud", label: "Salud", scope: "company" },
        ] } });
      }
      if (url.endsWith("/company/profile") && init?.method === "PATCH") {
        mutations.push(JSON.parse(String(init.body)));
        expect(new Headers(init.headers).get("X-Company-Profile-Revision")).toBe("0");
        return Response.json({ success: false, code: "COMPANY_PROFILE_REVISION_CONFLICT",
          message: "El perfil cambió en otra sesión." }, { status: 409 });
      }
      if (url.endsWith("/company/profile")) {
        return Response.json({ success: true, data: ++gets === 1 ? saved : {
          ...saved, revision: 1, website: "https://vigente.invalid",
        } });
      }
      throw new Error("Ruta inesperada: " + String(input));
    });

    render(<CompanyProfilePage />);
    const name = await screen.findByLabelText("Razón social");
    expect(name).toHaveAttribute("readonly");
    const website = screen.getByLabelText(/Sitio web/);
    expect(website).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Editar perfil" }));
    await screen.findByRole("option", { name: "Salud" });
    fireEvent.change(website, { target: { value: "https://cancelado.invalid" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancelar cambios" }));
    expect(website).toHaveValue("");
    expect(mutations).toEqual([]);

    fireEvent.click(screen.getByRole("button", { name: "Editar perfil" }));
    fireEvent.change(website, { target: { value: "https://pendiente.invalid" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios del perfil" }));
    await screen.findByText("El perfil cambió en otra sesión.");
    expect(mutations).toEqual([{ website: "https://pendiente.invalid" }]);
    expect(website).toHaveValue("https://pendiente.invalid");
    expect(screen.getByRole("button", { name: "Guardar cambios del perfil" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Recargar perfil vigente" }));
    await waitFor(() => expect(website).toHaveValue("https://vigente.invalid"));
    expect(website).toBeDisabled();
  });

  it("CompanyNotificationsProvider no ejecuta fetch cuando el rol es STUDENT", () => {
    mockSessionState.user.role = "STUDENT";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    render(
      <CompanyNotificationsProvider>
        <div>Contenido participante</div>
      </CompanyNotificationsProvider>,
    );

    expect(screen.getByText("Contenido participante")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("cancela solicitudes al cambiar de sesión o desmontar la pantalla", () => {
    tabSessionStore.write("company-jwt-epoch-1");
    let guard!: ReturnType<typeof useCompanySessionGuard>;
    function Probe() {
      guard = useCompanySessionGuard();
      return null;
    }

    const { rerender, unmount } = render(<Probe />);
    const previous = guard.beginRequest()!;
    const finished = guard.beginRequest()!;
    finished.finish();

    mockSessionState.sessionEpoch = 2;
    tabSessionStore.write("company-jwt-epoch-2");
    rerender(<Probe />);
    expect(previous.signal.aborted).toBe(true);
    expect(finished.signal.aborted).toBe(false);
    expect(guard.isActive(previous.snapshot)).toBe(false);

    const active = guard.beginRequest()!;
    expect(active.signal.aborted).toBe(false);
    unmount();
    expect(active.signal.aborted).toBe(true);
  });

  it("useCompanySessionGuard aborta descargas privadas si la empresa pierde approvalStatus APPROVED manteniendo token y sessionEpoch", async () => {
    tabSessionStore.write("company-jwt-approved");
    const createMock = vi.fn(() => "blob:should-not-happen");
    Object.defineProperty(URL, "createObjectURL", { value: createMock, configurable: true, writable: true });

    let capturedGuard!: ReturnType<typeof useCompanySessionGuard>;
    function Probe() {
      capturedGuard = useCompanySessionGuard();
      return null;
    }

    const { rerender } = render(<Probe />);
    let resolveDownload!: (blob: Blob) => void;
    let capturedSignal!: AbortSignal;
    const downloadPromise = capturedGuard.downloadPrivateBlob(
      (signal) => {
        capturedSignal = signal;
        return new Promise<{ blob: Blob; fileName: string }>((resolve) => {
          resolveDownload = (blob) => resolve({ blob, fileName: "cv.pdf" });
        });
      },
    );

    expect(capturedSignal.aborted).toBe(false);
    mockSessionState.user.approvalStatus = "PENDING";
    rerender(<Probe />);
    expect(capturedSignal.aborted).toBe(true);
    resolveDownload(new Blob(["%PDF-1.4"], { type: "application/pdf" }));

    await expect(downloadPromise).rejects.toMatchObject({ code: "SESSION_CHANGED" });
    expect(createMock).not.toHaveBeenCalled();
  });

  it("encola markRead detrás de un refresh en curso al abrir recurso y no navega si la lectura no se confirma", async () => {
    tabSessionStore.write("company-jwt-notif");
    let resolveRefresh!: (value: Response) => void;
    let getInboxCount = 0;
    let isMarkedRead = false;

    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith("/notifications") && (!init?.method || init.method === "GET")) {
        getInboxCount += 1;
        if (getInboxCount === 1) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                success: true,
                message: "ok",
                data: {
                  unreadCount: 1,
                  notifications: [
                    {
                      id: "n-1",
                      type: "NEW_APPLICANT",
                      message: "Nueva postulación en QA",
                      isRead: false,
                      metadata: { jobId: "job-1", applicationId: "app-1" },
                    },
                  ],
                },
              }),
              { status: 200, headers: { "Content-Type": "application/json" } },
            ),
          );
        }
        if (getInboxCount === 2) {
          return new Promise<Response>((resolve) => {
            resolveRefresh = resolve;
          });
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              message: "ok",
              data: {
                unreadCount: isMarkedRead ? 0 : 1,
                notifications: [
                  {
                    id: "n-1",
                    type: "NEW_APPLICANT",
                    message: "Nueva postulación en QA",
                    isRead: isMarkedRead,
                    metadata: { jobId: "job-1", applicationId: "app-1" },
                  },
                ],
              },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }
      if (url.endsWith("/notifications/n-1") && (!init?.method || init.method === "GET")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              message: "ok",
              data: {
                id: "n-1",
                type: "NEW_APPLICANT",
                message: "Nueva postulación en QA",
                isRead: false,
                metadata: { jobId: "job-1", applicationId: "app-1" },
              },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }
      if (url.endsWith("/notifications/n-1/read") && init?.method === "PATCH") {
        isMarkedRead = true;
        return Promise.resolve(
          new Response(
            JSON.stringify({ success: true, message: "ok", data: { id: "n-1", isRead: true } }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <CompanyNotificationsProvider>
        <CompanyNotificationsPage />
      </CompanyNotificationsProvider>,
    );

    expect(await screen.findByText("Nueva postulación en QA")).toBeInTheDocument();

    // Dispara un refresh pendiente en paralelo, espera que entre en vuelo y luego pulsa "Abrir recurso"
    fireEvent.click(screen.getByRole("button", { name: "Actualizar" }));
    await waitFor(() => {
      expect(typeof resolveRefresh).toBe("function");
    });
    fireEvent.click(screen.getByRole("button", { name: "Abrir recurso" }));

    resolveRefresh(
      new Response(
        JSON.stringify({
          success: true,
          message: "ok",
          data: {
            unreadCount: 1,
            notifications: [
              {
                id: "n-1",
                type: "NEW_APPLICANT",
                message: "Nueva postulación en QA",
                isRead: false,
                metadata: { jobId: "job-1", applicationId: "app-1" },
              },
            ],
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith("/company-vacancies/job-1/applicants/app-1");
    });
    const summary = fetchMock.mock.calls.map(([u, i]) => `${i?.method ?? "GET"} ${String(u)}`);
    expect(
      summary.some((entry) => entry.startsWith("PATCH ") && entry.endsWith("/notifications/n-1/read")),
    ).toBe(true);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("CompanyNotificationsProvider descarta respuestas tardías al cambiar sessionEpoch con la misma cuenta y limpia unreadCount ante error", async () => {
    tabSessionStore.write("company-jwt-epoch-1");
    let resolveFirstNotif!: (value: Response) => void;
    const firstNotifPending = new Promise<Response>((resolve) => {
      resolveFirstNotif = resolve;
    });

    let notifCalls = 0;
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes("/notifications")) {
        notifCalls += 1;
        if (notifCalls === 1) return firstNotifPending;
        if (notifCalls === 2) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                success: true,
                message: "ok",
                data: { notifications: [], unreadCount: 2 },
              }),
              { status: 200, headers: { "Content-Type": "application/json" } },
            ),
          );
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: false,
              message: "Servicio temporalmente no disponible.",
            }),
            { status: 503, headers: { "Content-Type": "application/json" } },
          ),
        );
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            success: true,
            message: "ok",
            data: {
              companyName: "Tech UAM Aliada",
              logoUrl: null,
              stats: { activeJobs: 1, draftJobs: 0, pausedJobs: 0, newCandidates: 0, reviewing: 0 },
              recentCandidates: [],
              candidatesPagination: { page: 1, total: 0, totalPages: 1, limit: 4 },
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const { rerender } = render(
      <CompanyNotificationsProvider>
        <CompanyLayout><CompanyDashboardPage /></CompanyLayout>
      </CompanyNotificationsProvider>,
    );

    // Esperar a que la petición del epoch 1 esté efectivamente en vuelo antes del cambio de sesión
    await waitFor(() => {
      expect(notifCalls).toBe(1);
    });

    // Simula logout + re-login con la misma cuenta (sessionEpoch 1 -> 2) antes de que resuelva la lectura anterior
    mockSessionState.sessionEpoch = 2;
    tabSessionStore.write("company-jwt-epoch-2");
    rerender(
      <CompanyNotificationsProvider>
        <CompanyLayout><CompanyDashboardPage /></CompanyLayout>
      </CompanyNotificationsProvider>,
    );

    resolveFirstNotif(
      new Response(
        JSON.stringify({
          success: true,
          message: "ok",
          data: {
            notifications: [
              { id: "stale", type: "SYSTEM", message: "AVISO OBSOLETO EPOCH 1", isRead: false },
            ],
            unreadCount: 99,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    expect(
      await screen.findByRole("link", { name: "Notificaciones empresariales, 2 sin leer" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /99 sin leer/ })).not.toBeInTheDocument();

    // Ante un fallo al refrescar, unreadCount se oculta inmediatamente (undefined)
    mockSessionState.sessionEpoch = 3;
    tabSessionStore.write("company-jwt-epoch-3");
    rerender(
      <CompanyNotificationsProvider>
        <CompanyLayout><CompanyDashboardPage /></CompanyLayout>
      </CompanyNotificationsProvider>,
    );

    await waitFor(() => {
      expect(
        screen.getByRole("link", { name: "Notificaciones empresariales" }),
      ).toBeInTheDocument();
    });
  });

  it("renderiza el dashboard empresarial con KPIs y filtro por estado", async () => {
    tabSessionStore.write("company-jwt-token");
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes("/company/reports?")) {
        return Promise.resolve(Response.json({ success: true, data: {
          summary: { applicationsByStatus: { ACCEPTED: 2, REJECTED: 1, PENDING: 3, WITHDRAWN: 5 } },
        } }));
      }
      if (url.endsWith("/company/dashboard/activity")) {
        const days = Array.from({ length: 7 }, (_, day) => ({
          date: `2026-11-${10 + day}`,
          count: day === 5 ? 3 : 0,
        }));
        return Promise.resolve(new Response(JSON.stringify({ success: true, message: "ok", data: { days } }), { headers: { "Content-Type": "application/json" } }));
      }
      if (url.includes("/company/dashboard")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              message: "ok",
              data: {
                companyName: "Tech UAM Aliada",
                logoUrl: null,
                stats: {
                  activeJobs: 3,
                  draftJobs: 1,
                  pausedJobs: 0,
                  newCandidates: 4,
                  reviewing: 2,
                },
                recentCandidates: [
                  {
                    applicationId: "app-1",
                    status: "PENDING",
                    appliedAt: "2026-11-18T10:00:00Z",
                    jobId: "job-1",
                    jobTitle: "Analista QA",
                    userId: "u-1",
                    fullName: "Ana Morales",
                    major: "Ingeniería en Sistemas",
                    profilePictureUrl: null,
                  },
                ],
                candidatesPagination: { page: 1, total: 1, totalPages: 1, limit: 4 },
              },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify({ success: true, message: "ok", data: { notifications: [], unreadCount: 0 } }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<CompanyDashboardPage />);

    expect(await screen.findByText("Hola, Tech UAM Aliada")).toBeInTheDocument();
    expect(screen.getByText("Ana Morales")).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: /Seleccionadas 2/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Tasa de respuesta 50 %/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "En revisión" }));
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([url]) =>
          String(url).includes("/company/dashboard?candidateStatus=REVIEWING"),
        ),
      ).toBe(true);
    });
  });

  it("compara candidatos de la vacante cargada y omite filas con IDs de vacantes ajenas", async () => {
    tabSessionStore.write("company-jwt-token");
    const data = {
      job: { id: "job-1", title: "Vacante QA", status: "OPEN", versionNumber: 1 },
      totalApplications: 3,
      applications: [
        ["Ana", "job-1", "Formación registrada", 2028],
        ["Daniel", "job-1", "Ingeniería Industrial", null],
        ["Candidata ajena", "other-job", "Datos ajenos", 2027],
      ].map(([firstName, jobId, major, graduationYear], index) => ({
        id: "app-" + index, jobId, status: "PENDING", appliedAt: "2026-11-12T00:00:00Z",
        user: { studentProfile: { firstName, lastName: "QA", major, graduationYear } },
      })),
    };
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({ success: true, message: "ok", data }));
    const view = render(<CompanyJobApplicantsView key="list" jobId="job-1" />);
    const first = await screen.findByRole("checkbox", { name: "Comparar a Ana QA" });
    expect(screen.queryByText(/Candidata ajena/)).not.toBeInTheDocument();
    const compare = screen.getByRole("button", { name: "Comparar candidatos" });
    fireEvent.click(first);
    expect(compare).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox", { name: "Comparar a Daniel QA" }));
    fireEvent.click(compare);
    expect(replaceMock).toHaveBeenLastCalledWith("/company-vacancies/job-1/compare?ids=app-0%2Capp-1");
    view.rerender(<CompanyJobApplicantsView key="compare" jobId="job-1" initialIds={["app-0", "app-1", "app-2"]} comparisonRoute />);
    expect(await screen.findByRole("columnheader", { name: "Daniel QA" })).toBeInTheDocument();
    expect(screen.queryByText(/Candidata ajena/)).not.toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "2028" })).toBeInTheDocument();
    expect(screen.getAllByRole("cell", { name: "Sin información registrada" }).length).toBeGreaterThan(0);
    fireEvent.click(within(screen.getByRole("table")).getByRole("button", { name: "Quitar a Daniel QA de la comparación" }));
    expect(replaceMock).toHaveBeenLastCalledWith("/company-vacancies/job-1/applicants?selected=app-0");
    view.rerender(<CompanyJobApplicantsView key="return" jobId="job-1" initialIds={["app-0"]} />);
    expect(await screen.findByRole("checkbox", { name: "Comparar a Ana QA" })).toBeChecked();
    expect(screen.getByRole("button", { name: "Comparar candidatos" })).toBeDisabled();
  });

  it("valida cada paso del wizard y conserva los campos al retroceder", () => {
    render(<VacancyFormWorkspace />);
    const next = () => fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    next();
    const title = screen.getByLabelText("Título del puesto *");
    expect(title).toHaveAccessibleDescription("Ingresa el título del puesto.");
    fireEvent.change(title, { target: { value: "Vacante conservada" } });
    fireEvent.change(screen.getByLabelText(/Ubicación/), { target: { value: "Managua" } });
    next();
    expect(screen.getByRole("heading", { name: "Describe el perfil que buscas" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Requisitos del perfil *"), { target: { value: "Trabajo en equipo" } });
    fireEvent.click(screen.getByRole("button", { name: "Atrás" }));
    expect(screen.getByLabelText("Título del puesto *")).toHaveValue("Vacante conservada");
    next();
    expect(screen.getByLabelText("Requisitos del perfil *")).toHaveValue("Trabajo en equipo");
  });

  it("restaura un borrador incompleto al paso RN-10 correspondiente", async () => {
    searchQuery.value = "saved=draft&step=4";
    tabSessionStore.write("company-jwt-token");
    const draft = {
      id: "draft-1", title: "Vacante parcialmente completada", status: "DRAFT",
      modality: "REMOTE", slotsAvailable: 1, applicationLimit: 10,
      description: "Descripción guardada",
    };
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response(
      JSON.stringify({ success: true, data: [draft], message: "ok" }),
      { headers: { "Content-Type": "application/json" } },
    ));

    render(<VacancyFormWorkspace jobId="draft-1" />);
    expect(await screen.findByRole("heading", { name: "Describe el perfil que buscas" })).toBeInTheDocument();
    expect(screen.getByLabelText("Descripción de funciones y alcance *")).toHaveValue(draft.description);
    expect(screen.queryByRole("button", { name: "Enviar a revisión" })).not.toBeInTheDocument();
  });

  it("permite reintentar la gráfica semanal sin inventar resultados ante un error", async () => {
    tabSessionStore.write("company-jwt-token");
    const days = Array.from({ length: 7 }, (_, index) => ({ date: "2026-11-" + (12 + index), count: 0 }));
    const fetchMock = vi.spyOn(globalThis, "fetch")
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true, message: "ok", data: { days } }), { headers: { "Content-Type": "application/json" } }));
    render(<CompanyDashboardActivity refresh={0} />);
    expect(await screen.findByText("No pudimos cargar la actividad semanal")).toBeInTheDocument();
    expect(screen.queryByText(/Sin postulaciones nuevas/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText(/Sin postulaciones nuevas/)).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(7);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("renderiza VacancyPreview con la misma fuente de datos del formulario", () => {
    const form = {
      ...createEmptyVacancyForm(),
      title: "Pasantía en Ciencia de Datos",
      description: "Análisis de tableros e indicadores.",
      requirements: "SQL y Python básico.",
      opportunityType: "INTERNSHIP" as const,
      modality: "REMOTE" as const,
      targetCareers: ["Ingeniería en Sistemas de Información"],
      slotsAvailable: 2,
      applicationLimit: 30,
    };

    render(<VacancyPreview form={form} companyName="UAM Labs" />);

    expect(screen.getByText("Pasantía en Ciencia de Datos")).toBeInTheDocument();
    expect(screen.getByText("Pasantía")).toBeInTheDocument();
    expect(screen.getByText(/Remota · Remoto/)).toBeInTheDocument();
    expect(screen.getByText("Ingeniería en Sistemas de Información")).toBeInTheDocument();
  });

  it("oculta PII cuando application.jobId no corresponde a la ruta y exige confirmación no contractual en ACCEPTED", async () => {
    tabSessionStore.write("company-jwt-token");

    const fetchMismatch = vi.fn().mockImplementation((url: string) => {
      if (url.includes("/applications/app-1/history")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              message: "ok",
              data: { applicationId: "app-1", jobVersion: null, events: [], documents: [] },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            success: true,
            message: "ok",
            data: {
              job: { id: "job-1", title: "Vacante 1", status: "OPEN", opportunityType: "VACANCY", versionNumber: 1 },
              totalApplications: 1,
              applications: [
                {
                  id: "app-1",
                  jobId: "OTHER-JOB",
                  jobVersionId: null,
                  cvDocumentId: null,
                  status: "REVIEWING",
                  appliedCvUrl: null,
                  appliedAt: "2026-11-18T10:00:00Z",
                  withdrawnAt: null,
                  updatedAt: "2026-11-18T10:00:00Z",
                  jobVersion: null,
                  cvDocument: null,
                  user: {
                    id: "u-9",
                    email: "secreto@uamv.edu.ni",
                    role: "STUDENT",
                    profilePictureUrl: null,
                    studentProfile: {
                      firstName: "Nombre",
                      lastName: "Privado",
                      major: "Sistemas",
                      graduationYear: 2027,
                      experience: null,
                      skills: [],
                      preferredModalities: [],
                      preferredCity: null,
                      availability: null,
                      languages: [],
                    },
                  },
                },
              ],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    });
    vi.stubGlobal("fetch", fetchMismatch);

    const { unmount } = render(
      <CompanyApplicantDetailView jobId="job-1" applicationId="app-1" />,
    );

    expect(await screen.findByText("Postulación no disponible")).toBeInTheDocument();
    expect(screen.queryByText("secreto@uamv.edu.ni")).not.toBeInTheDocument();
    unmount();

    const fetchMatched = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === "PATCH") {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              message: "ok",
              data: {
                application: { id: "app-2", jobId: "job-1", status: "ACCEPTED", updatedAt: "2026-11-18T12:00:00Z" },
                notificationId: "n-9",
                jobAutoClosed: true,
              },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }
      if (url.includes("/history")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              message: "ok",
              data: { applicationId: "app-2", jobVersion: null, events: [], documents: [] },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            success: true,
            message: "ok",
            data: {
              job: { id: "job-1", title: "Vacante 1", status: "OPEN", opportunityType: "VACANCY", versionNumber: 1 },
              totalApplications: 1,
              applications: [
                {
                  id: "app-2",
                  jobId: "job-1",
                  jobVersionId: null,
                  cvDocumentId: null,
                  status: "REVIEWING",
                  appliedCvUrl: null,
                  appliedAt: "2026-11-18T10:00:00Z",
                  withdrawnAt: null,
                  updatedAt: "2026-11-18T10:00:00Z",
                  jobVersion: null,
                  cvDocument: null,
                  user: {
                    id: "u-2",
                    email: "carlos@uamv.edu.ni",
                    role: "STUDENT",
                    profilePictureUrl: null,
                    studentProfile: {
                      firstName: "Carlos",
                      lastName: "Pérez",
                      major: "Ingeniería Industrial",
                      graduationYear: 2026,
                      experience: "Prácticas de calidad",
                      skills: ["Excel", "Lean"],
                      preferredModalities: [],
                      preferredCity: "Managua",
                      availability: "Inmediata",
                      languages: [{ language: "Inglés", level: "B2" }],
                    },
                  },
                },
              ],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    });
    vi.stubGlobal("fetch", fetchMatched);

    render(<CompanyApplicantDetailView jobId="job-1" applicationId="app-2" />);
    expect(await screen.findByText("Carlos Pérez")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Seleccionar candidato" }));
    expect(
      await screen.findByText(/no confirma ni formaliza una contratación laboral/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Confirmar decisión" }));
    expect(
      await screen.findByText(/La vacante fue cerrada automáticamente/i),
    ).toBeInTheDocument();
  });
});
