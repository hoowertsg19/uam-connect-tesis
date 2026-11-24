import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { ParticipantApplications } from "@/features/participant/applications-page";
import { apiClient, ApiError } from "@/lib/api";

vi.mock("@/lib/api", async (original) => ({
  ...await original<typeof import("@/lib/api")>(),
  apiClient: { get: vi.fn(), patch: vi.fn() },
}));
vi.mock("@/components/layout/participant-layout", () => ({
  ParticipantLayout: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));
vi.mock("@/features/auth/context/session-provider", () => ({
  useSession: () => ({ user: { id: "owner", role: "STUDENT" } }),
}));

const application = {
  id: "mine", jobId: "job", status: "PENDING", appliedAt: "2026-11-18T12:00:00Z",
  job: { title: "Vacante", status: "OPEN", companyProfile: { companyName: "Empresa" } },
  jobVersion: { title: "Versión de mi postulación" },
};
const history = {
  documents: [], jobVersion: { versionNumber: 1 },
  events: [{ id: "sent", eventType: "EV_APP_01", toStatus: "PENDING", createdAt: "2026-11-18T12:00:00Z" }],
};

describe("Actualización del seguimiento de postulaciones", () => {
  beforeEach(() => {
    vi.mocked(apiClient.get).mockReset();
    vi.mocked(apiClient.patch).mockReset();
  });

  it("actualiza el estado y los eventos sin abandonar el detalle abierto", async () => {
    let status = "PENDING";
    vi.mocked(apiClient.get).mockImplementation(async (path) => {
      if (path.endsWith("/history")) return {
        ...history,
        events: [...history.events, ...(status === "ACCEPTED" ? [{
          id: "accepted", eventType: "EV_APP_02", fromStatus: "REVIEWING", toStatus: status, createdAt: "2026-11-18T13:00:00Z",
        }] : [])],
      };
      return [{ ...application, status }];
    });
    render(<ParticipantApplications id="mine" />);
    await screen.findByRole("heading", { name: "Enviada" });
    await screen.findByText("Postulación enviada", { exact: true });
    vi.mocked(apiClient.patch).mockImplementationOnce(async () => {
      status = "REVIEWING";
      throw new ApiError({ kind: "http", status: 409, message: "La empresa está revisando la postulación." });
    });
    fireEvent.click(screen.getByRole("button", { name: "Retirar postulación" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar retiro" }));
    await screen.findByRole("dialog", { name: "El estado de la postulación cambió" });
    fireEvent.click(screen.getByRole("button", { name: /^Cerrar$/ }));
    await screen.findByRole("heading", { name: "En revisión" });
    status = "ACCEPTED";
    fireEvent.click(screen.getByRole("button", { name: "Actualizar seguimiento" }));
    await screen.findByRole("heading", { name: "Aceptada" });
    await screen.findByText("Estado actualizado", { exact: true });
    expect(screen.queryByRole("button", { name: "Retirar postulación" })).toBeNull();
  });

  it("consulta nuevamente el historial y permite recuperar una actualización fallida", async () => {
    let fail = false;
    vi.mocked(apiClient.get).mockImplementation(async (path) => {
      if (fail && !path.endsWith("/history")) throw new TypeError("Sin conexión");
      return path.endsWith("/history") ? history : [application];
    });
    render(<ParticipantApplications id="mine" />);
    await screen.findByText("Postulación enviada", { exact: true });
    const initialHistoryCalls = vi.mocked(apiClient.get).mock.calls.filter(([path]) => path.endsWith("/history")).length;
    fireEvent.click(screen.getByRole("button", { name: "Actualizar seguimiento" }));
    await waitFor(() => expect(vi.mocked(apiClient.get).mock.calls.filter(([path]) => path.endsWith("/history")).length)
      .toBeGreaterThan(initialHistoryCalls));
    fail = true;
    fireEvent.click(screen.getByRole("button", { name: "Actualizar seguimiento" }));
    await screen.findByRole("alert");
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    await screen.findByRole("heading", { name: "Enviada" });
  });
});
