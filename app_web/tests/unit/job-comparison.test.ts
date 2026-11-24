import { describe, expect, it, vi } from "vitest";
import { apiClient } from "@/lib/api";
import { toggleComparison } from "@/features/participant/job-comparison-state";
import { getPublicCompany, publicImageUrl, updateCompanyFollow } from "@/features/participant/company-profile-api";

vi.mock("@/lib/api", () => ({ apiClient: { get: vi.fn(), put: vi.fn() } }));

describe("Comparación y perfil público", () => {
  it("limita la selección a dos vacantes distintas y permite retirar y reemplazar", () => {
    const first = { id: "1", title: "Primera" };
    const second = { id: "2", title: "Segunda" };
    const third = { id: "3", title: "Tercera" };
    const selected = toggleComparison(toggleComparison([], first), second);
    expect(toggleComparison(selected, third)).toBe(selected);
    expect(toggleComparison(toggleComparison(selected, first), third)).toEqual([second, third]);
    expect(toggleComparison([first], first)).toEqual([]);
  });

  it("consulta y actualiza con el contrato autenticado de la empresa", async () => {
    const signal = new AbortController().signal;
    await getPublicCompany("test/company", "page=2", signal);
    expect(apiClient.get).toHaveBeenCalledWith("/participants/companies/test%2Fcompany?page=2", { auth: "required", signal });
    await updateCompanyFollow("test", { following: false }, signal);
    expect(apiClient.put).toHaveBeenCalledWith("/participants/companies/test/follow", { following: false }, { auth: "required", signal });
  });

  it("usa imágenes públicas HTTPS sin credenciales incrustadas", () => {
    expect(publicImageUrl("https://example.test/logo.png")).toBe("https://example.test/logo.png");
    expect(publicImageUrl("https://name:pass@example.test/logo.png")).toBeNull();
    expect(publicImageUrl("data:image/png,x")).toBeNull();
  });
});
