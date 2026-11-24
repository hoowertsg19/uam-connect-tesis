import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { JobApplication } from "@/features/participant/job-application";
import { InternshipEnrollmentField, InternshipProgress } from "@/features/participant/internship";
import type { ParticipantJob } from "@/features/participant/job-catalog-api";

vi.mock("@/features/auth/context/session-provider", () => ({
  useSession: () => ({ user: { id: "participant", canApply: true } }),
}));

const job: ParticipantJob = { id: "job", title: "Oportunidad", saved: false, status: "OPEN", jobVersionId: "version" };

describe("T07 · pasantías en Next.js", () => {
  it("bloquea la pasantía antes de iniciar y enlaza el seguimiento, manteniendo disponible el empleo", () => {
    const { rerender } = render(<JobApplication job={{ ...job, internship: {
      kind: "CURRICULAR", eligible: false, applicationId: "committed",
      message: "Ya tienes una pasantía aceptada o activa.",
    } }} refreshing={false} onVersionChanged={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Postularme" })).toBeNull();
    expect(screen.getByRole("link", { name: "Ver seguimiento de pasantía" }).getAttribute("href")).toBe("/student-applications/committed");
    rerender(<JobApplication job={{ ...job, opportunityType: "VACANCY" }} refreshing={false} onVersionChanged={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Postularme" })).toBeTruthy();
  });

  it("permite elegir entre matrículas elegibles y conserva la reserva durante cancelación pendiente", () => {
    const { rerender } = render(<form><InternshipEnrollmentField enrollments={[
      { id: "a", programName: "Carrera A", completed: true },
      { id: "b", programName: "Carrera B", completed: false },
      { id: "c", programName: "Carrera C", completed: false },
    ]} /></form>);
    const select = screen.getByRole("combobox", { name: "Matrícula académica" }) as HTMLSelectElement;
    expect((screen.getByRole("option", { name: /Carrera A/ }) as HTMLOptionElement).disabled).toBe(true);
    fireEvent.change(select, { target: { value: "c" } });
    expect(select.value).toBe("c");
    rerender(<InternshipProgress current={{ applicable: true, commitment: {
      status: "ACCEPTED_PENDING_START", kind: "CURRICULAR", cancelRequested: true, reconciled: false,
    } }} />);
    expect(screen.getByRole("status").textContent).toContain("La reserva sigue vigente");
  });
});
