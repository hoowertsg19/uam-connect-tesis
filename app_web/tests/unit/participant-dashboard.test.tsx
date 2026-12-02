import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ParticipantRoutesLayout from "@/app/(participant)/layout";
import StudentDashboardPage from "@/app/(participant)/student-dashboard/page";
import { SessionProvider, useSession } from "@/features/auth/context/session-provider";
import { tabSessionStore } from "@/lib/auth";
import type { Role } from "@/types/api";

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }), usePathname: () => "/student-dashboard" }));

const privateCalls: string[] = [];
const ada = {
  id: "ada", email: "ada@uamv.edu.ni", role: "STUDENT", firstName: "Ada", lastName: "Suárez",
  approvalStatus: "APPROVED", verified: true, emailVerified: true, canApply: true,
  profilePictureUrl: null, authVersion: 0, requiresEmailVerification: false, requiresRegistrationReview: false,
} as const;
const mia = { ...ada, id: "mia", email: "mia@uamv.edu.ni", firstName: "Mía", lastName: "Ríos", role: "ALUMNI" } as const;
const profile = {
  id: "profile", userId: ada.id, firstName: ada.firstName, lastName: ada.lastName, role: ada.role,
  cif: "20283010", major: "Ingeniería Industrial", graduationYear: 2028, profilePictureUrl: null,
  skills: ["Datos"], languages: [{ language: "es", level: "NATIVE" }], experienceProjects: [],
  preferredCity: "Managua", availability: null, cvUrl: null,
};
const job = { id: "job", title: "Analista de datos", companyProfile: { companyName: "Empresa de prueba" }, modality: "HYBRID", opportunityType: "VACANCY" };
const recommendation = { jobs: [job], counts: { recommended: 8, saved: 2 } };
const application = { id: "application", status: "REVIEWING", jobVersion: { title: "Versión postulada" }, job: { title: "Versión actual" } };

function jwt(userId: string, role: Role) {
  const claims = { userId, role, authVersion: 0, exp: Math.floor(Date.now() / 1000) + 900 };
  return `eyJhbGciOiJIUzI1NiJ9.${btoa(JSON.stringify(claims)).replace(/=+$/, "")}.firma`;
}

function response(data: unknown, status = 200, code?: string) {
  return new Response(JSON.stringify({
    success: status === 200, data, code, message: status === 200 ? "OK" : "Error de prueba",
  }), { status, headers: { "Content-Type": "application/json" } });
}

const defaults = (path: string, account: typeof ada | typeof mia) => {
  if (path === "/auth/me") return response(account);
  if (path === "/profile/student") return response({ ...profile, firstName: account.firstName, userId: account.id });
  if (path.includes("/jobs/recommended")) return response(recommendation);
  if (path === "/participants/jobs/saved") return response([]);
  if (path === "/participants/applications") return response([application]);
  throw new Error(`Ruta inesperada: ${path}`);
};

async function setup({
  role = "STUDENT",
  stored = true,
  route,
}: {
  role?: Role;
  stored?: boolean;
  route?: (path: string, user: typeof ada | typeof mia) => Response | Promise<Response> | undefined;
} = {}) {
  if (stored) tabSessionStore.write(jwt(ada.id, role));
  vi.stubGlobal("fetch", vi.fn((url: string, init: RequestInit) => {
    const path = new URL(url, "http://localhost").pathname.replace(/^\/api/, "");
    const token = new Headers(init.headers).get("Authorization");
    const user = token && JSON.parse(atob(token.split(".")[1] ?? "")).userId === mia.id ? mia : ada;
    if (path === "/session/logout") return Promise.resolve(response(null));
    if (path === "/session/login") return Promise.resolve(response({ token: jwt(mia.id, mia.role), user: mia }));
    if (path === "/auth/me" && user === ada) return Promise.resolve(response({ ...ada, role }));
    if (path !== "/auth/me") privateCalls.push(path);
    return Promise.resolve(route?.(path, user) ?? defaults(path, user));
  }));

  let latest: ReturnType<typeof useSession>;
  function Probe() {
    latest = useSession();
    return null;
  }
  const page = await StudentDashboardPage({ searchParams: Promise.resolve({}) });
  render(<SessionProvider><Probe /><ParticipantRoutesLayout>{page}</ParticipantRoutesLayout></SessionProvider>);
  return () => latest;
}

describe("PAR-01 y la sesión del participante", () => {
  beforeEach(() => {
    sessionStorage.clear();
    window.name = "";
    replace.mockReset();
    privateCalls.length = 0;
  });
  afterEach(() => vi.unstubAllGlobals());

  it("carga datos reales del contrato para una sesión de estudiante", async () => {
    await setup();
    expect(await screen.findByRole("heading", { name: "Hola, Ada" })).toBeInTheDocument();
    expect(await screen.findByText(/Ingeniería Industrial/)).toBeInTheDocument();
    expect(screen.getByText("Ada Suárez")).toBeInTheDocument();
    expect(await screen.findByText("Analista de datos")).toBeInTheDocument();
    expect(screen.getByText("Versión postulada")).toBeInTheDocument();
  });

  it("redirige sin sesión y no inicia solicitudes privadas", async () => {
    await setup({ stored: false });
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
    expect(privateCalls).toEqual([]);
  });

  it.each(["COMPANY", "ADMIN"] as const)("rechaza una sesión %s", async (role) => {
    await setup({ role, route: () => { throw new Error("El rol no debe consultar el dashboard."); } });
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/route-denied?required=participant"));
    expect(privateCalls).toEqual([]);
  });

  it("presenta la carga y las métricas respetan los totales del backend", async () => {
    let resolve!: (value: Response) => void;
    const pending = new Promise<Response>((done) => { resolve = done; });
    await setup({ route: (path) => path.includes("/jobs/recommended") ? pending : undefined });
    expect(await screen.findByRole("status", { name: "Cargando las recomendaciones" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Recomendadas: 0")).not.toBeInTheDocument();
    await act(async () => resolve(response(recommendation)));
    expect(screen.getByLabelText("Recomendadas: 8")).toHaveTextContent("8");
    expect(screen.getByLabelText("Vacantes guardadas: 2")).toHaveTextContent("2");
    expect(screen.getByLabelText("Postulaciones: 1")).toHaveTextContent("1");
    expect(screen.getByRole("progressbar")).toHaveAttribute("value", "40");
  });

  it("distingue un estado vacío de una carga pendiente", async () => {
    await setup({ route: (path) => {
      if (path.includes("/jobs/recommended")) return response({ jobs: [], counts: { recommended: 0, saved: 0 } });
      if (path === "/participants/applications") return response([]);
    } });
    expect(await screen.findByText("Aún no hay oportunidades recomendadas")).toBeInTheDocument();
    expect(screen.getByText("Todavía no tienes postulaciones.")).toBeInTheDocument();
    expect(screen.getByLabelText("Recomendadas: 0")).toBeInTheDocument();
  });

  it("reintenta el recurso que falla sin volver a pedir el perfil", async () => {
    let calls = 0;
    await setup({ route: (path) => path.includes("/jobs/recommended") && calls++ === 0 ? response(null, 503) : undefined });
    expect(await screen.findByRole("alert")).toHaveTextContent("No se pudo cargar las recomendaciones");
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("Analista de datos")).toBeInTheDocument();
    expect(calls).toBe(2);
    expect(privateCalls.filter((path) => path === "/profile/student")).toHaveLength(1);
  });

  it("descarta datos y un 401 tardío al cambiar de cuenta", async () => {
    let resolve!: (value: Response) => void;
    const pending = new Promise<Response>((done) => { resolve = done; });
    const session = await setup({
      route: (path, account) => {
        if (path.includes("/jobs/recommended")) return account === ada ? pending : response({ jobs: [], counts: { recommended: 0, saved: 0 } });
        if (path === "/participants/applications" && account === mia) return response([]);
      },
    });
    expect(await screen.findByText("Versión postulada")).toBeInTheDocument();
    await act(async () => { await session().signIn("participant", { email: mia.email, password: "Password9!" }); });
    expect(await screen.findByRole("heading", { name: "Hola, Mía" })).toBeInTheDocument();
    expect(screen.queryByText("Versión postulada")).not.toBeInTheDocument();
    await act(async () => resolve(response(null, 401, "SESSION_REVOKED")));
    expect(await screen.findByText("Aún no hay oportunidades recomendadas")).toBeInTheDocument();
    expect(session().user?.id).toBe(mia.id);
  });

  it("limpia los datos privados ante revocación", async () => {
    let resolve!: (value: Response) => void;
    const pending = new Promise<Response>((done) => { resolve = done; });
    await setup({ route: (path) => path.includes("/jobs/recommended") ? pending : undefined });
    expect(await screen.findByText("Versión postulada")).toBeInTheDocument();
    await act(async () => resolve(response(null, 401, "SESSION_REVOKED")));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login?reason=revoked"));
    expect(screen.queryByText("Versión postulada")).not.toBeInTheDocument();
    expect(tabSessionStore.read()).toBeNull();
  });
});
