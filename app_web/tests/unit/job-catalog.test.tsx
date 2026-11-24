import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { apiClient } from "@/lib/api";
import { getJobPage, jobHref, parseJobQuery } from "@/features/participant/job-catalog-api";
import { VacancyCard } from "@/features/participant/job-catalog";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/api")>(),
  apiClient: { get: vi.fn(), post: vi.fn() },
}));

describe("Catálogo del participante", () => {
  it("normaliza parámetros inválidos y conserva los filtros válidos al navegar al detalle", () => {
    const { view, params, page } = parseJobQuery(new URLSearchParams(
      "search=%20datos%20&page=0&modality=REMOTE&sort=saved&opportunityType=INVALID&secret=ignored",
    ));
    expect(view).toBe("explore");
    expect(page).toBe(1);
    expect(jobHref("a/b", params.toString())).toBe("/student-vacancies/a%2Fb?search=datos&modality=REMOTE");
  });

  it("solicita páginas al servidor y mantiene la elegibilidad del endpoint recomendado", async () => {
    const signal = new AbortController().signal;
    await getJobPage("view=saved&page=2", signal);
    expect(apiClient.get).toHaveBeenLastCalledWith("/participants/jobs/catalog?view=saved&page=2&limit=5", { auth: "required", signal });
    await getJobPage("view=recommended&page=2&search=prueba", signal);
    expect(apiClient.get).toHaveBeenLastCalledWith("/participants/jobs/recommended?page=2&limit=5", { auth: "required", signal });
  });

  it("expone motivos recibidos y confirma el guardado únicamente con la respuesta del servidor", async () => {
    let confirm!: (result: { saved: boolean }) => void;
    vi.mocked(apiClient.post).mockImplementationOnce(() => new Promise((resolve) => { confirm = resolve; }));
    const onSaved = vi.fn();
    render(<VacancyCard job={{ id: "one", title: "Vacante de prueba", status: "OPEN", saved: false, matchReasons: ["Coincide con tu carrera"] }}
      query="view=recommended" recommended onSaved={onSaved} />);
    expect(screen.getByText("Coincide con tu carrera")).toBeVisible();
    const bookmark = screen.getByRole("button", { name: "Guardar Vacante de prueba" });
    fireEvent.click(bookmark);
    expect(bookmark).toHaveAttribute("aria-pressed", "false");
    await act(async () => confirm({ saved: true }));
    await waitFor(() => expect(bookmark).toHaveAttribute("aria-pressed", "true"));
    expect(onSaved).toHaveBeenCalledWith(true);
  });

  it("permite quitar una guardada no disponible y bloquea la repetición de una operación fallida", async () => {
    vi.mocked(apiClient.post).mockRejectedValueOnce(new Error("Error sintético"));
    const onSaved = vi.fn();
    render(<VacancyCard job={{ id: "two", title: "Oportunidad no disponible", unavailable: true, saved: true }}
      query="view=saved" recommended={false} onSaved={onSaved} />);
    expect(screen.queryByRole("link")).toBeNull();
    const bookmark = screen.getByRole("button", { name: "Guardar Oportunidad no disponible" });
    fireEvent.click(bookmark);
    expect(await screen.findByRole("alert")).toHaveTextContent("Actualiza la vista");
    expect(bookmark).toHaveAttribute("aria-pressed", "true");
    expect(bookmark).toBeDisabled();
    expect(onSaved).not.toHaveBeenCalled();
  });
});
