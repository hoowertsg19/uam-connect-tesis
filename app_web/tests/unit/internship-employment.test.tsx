import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CompanyInternshipsPage, EmploymentResultForm } from "@/features/company/internships-page";

const get = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams("application=app-01") }));
vi.mock("@/features/auth/context/session-provider", () => ({ useSession: () => ({ user: { id: "company" }, sessionEpoch: 1 }) }));
vi.mock("@/components/layout/company-layout", () => ({ CompanyLayout: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("@/features/company/session-guard", () => {
  const guard = { capture: () => ({ userId: "company" }), assertActive: () => {} };
  return { useCompanySessionGuard: () => guard };
});
vi.mock("@/lib/api", async (original) => {
  const api = await original<typeof import("@/lib/api")>();
  return { ...api, apiClient: { ...api.apiClient, get } };
});

describe("T08 · registro laboral empresarial", () => {
  it("muestra la matrícula vinculada y reserva el formulario para una pasantía finalizada", async () => {
    get.mockResolvedValue({
      applicationId: "app-01", jobId: "job", participant: "Persona QA", title: "Pasantía QA",
      commitment: { status: "ACTIVE", startedAt: "2026-10-11T12:00:00Z" },
      enrollment: { code: "QA", name: "Carrera QA" }, kind: "CURRICULAR", outcome: null, history: [],
    });
    render(<CompanyInternshipsPage />);
    expect(await screen.findByText("Carrera QA")).toBeTruthy();
    expect(screen.getByText("Activa")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Registrar resultado laboral" })).toBeNull();
  });

  it("requiere confirmar un no contratado y no envía fecha ni cargo", async () => {
    const save = vi.fn(async () => {});
    render(<EmploymentResultForm save={save} reload={vi.fn()} />);
    fireEvent.change(screen.getByRole("combobox", { name: "Resultado laboral" }), { target: { value: "NOT_HIRED" } });
    expect(screen.queryByLabelText("Fecha de contratación")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Registrar resultado laboral" }));
    const dialog = screen.getByRole("dialog", { name: "Confirmar resultado laboral" });
    expect(within(dialog).getByText(/No contratado/)).toBeTruthy();
    expect(save).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirmar" }));
    await waitFor(() => expect(save).toHaveBeenCalledWith({ status: "NOT_HIRED" }, expect.any(AbortSignal)));
  });

  it("pide fecha y conserva el cargo, y muestra el error cuando el servidor rechaza el registro", async () => {
    const save = vi.fn(async () => { throw new Error("Conflicto de ejemplo"); });
    render(<EmploymentResultForm save={save} reload={vi.fn()} />);
    fireEvent.change(screen.getByRole("combobox", { name: "Resultado laboral" }), { target: { value: "HIRED" } });
    const date = screen.getByLabelText("Fecha de contratación") as HTMLInputElement;
    expect(date.required).toBe(true);
    fireEvent.change(date, { target: { value: "2026-10-10" } });
    fireEvent.change(screen.getByLabelText(/Cargo/), { target: { value: " Analista QA " } });
    fireEvent.click(screen.getByRole("button", { name: "Registrar resultado laboral" }));
    const dialog = screen.getByRole("dialog", { name: "Confirmar resultado laboral" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirmar" }));
    await waitFor(() => expect(save).toHaveBeenCalledWith(
      { status: "HIRED", hiredOn: "2026-10-10", position: "Analista QA" }, expect.any(AbortSignal),
    ));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("dialog")).toBeTruthy();
  });
});
