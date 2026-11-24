import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CompanyOperationGate } from "@/features/company/operation-gate";

const fake = vi.hoisted(() => ({
  get: vi.fn(),
  signOut: vi.fn(),
  path: "/company-vacancies/new",
}));

vi.mock("next/navigation", () => ({ usePathname: () => fake.path }));
vi.mock("@/lib/api", () => ({ apiClient: { get: fake.get } }));
vi.mock("@/features/auth/context/session-provider", () => ({ useSession: () => ({ signOut: fake.signOut }) }));

describe("Habilitación de la empresa web", () => {
  beforeEach(() => {
    fake.get.mockReset();
    fake.path = "/company-vacancies/new";
  });

  it("bloquea el enlace directo y monta el contenido al confirmar la reactivación", async () => {
    fake.get.mockResolvedValueOnce({ operationStatus: "SUSPENDED", canOperate: false })
      .mockResolvedValueOnce({ operationStatus: "ENABLED", canOperate: true });
    render(<CompanyOperationGate><p>Formulario privado</p></CompanyOperationGate>);
    expect(screen.queryByText("Formulario privado")).toBeNull();
    expect(await screen.findByRole("heading", { name: "Empresa suspendida" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Consultar avisos" })).toHaveAttribute("href", "/company-notifications");
    fireEvent.click(screen.getByRole("button", { name: "Actualizar estado" }));
    expect(await screen.findByText("Formulario privado")).toBeVisible();
  });

  it("recupera el estado al retomar el foco y conserva el acceso al buzón", async () => {
    fake.get.mockResolvedValueOnce({ operationStatus: "ENABLED", canOperate: true })
      .mockResolvedValueOnce({ operationStatus: "SUSPENDED", canOperate: false });
    const view = render(<CompanyOperationGate><p>Formulario privado</p></CompanyOperationGate>);
    expect(await screen.findByText("Formulario privado")).toBeVisible();
    fireEvent.focus(window);
    expect(await screen.findByRole("heading", { name: "Empresa suspendida" })).toBeVisible();
    fake.path = "/company-notifications";
    view.rerender(<CompanyOperationGate><p>Avisos de la empresa</p></CompanyOperationGate>);
    expect(screen.getByText("Avisos de la empresa")).toBeVisible();
    expect(fake.get).toHaveBeenCalledTimes(2);
  });
});
