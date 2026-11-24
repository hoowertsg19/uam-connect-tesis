import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { apiClient } from "@/lib/api";
import { AcademicGradeConsents } from "@/features/participant/academic-grade-consents";
import { AuthorizedGrades } from "@/features/company/authorized-grades";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("revoca un permiso histórico usando su ID y consulta de nuevo el estado", async () => {
  const user = userEvent.setup();
  const get = vi.spyOn(apiClient, "get").mockResolvedValueOnce({ applications: [{
    applicationId: "app-1", enrollmentId: "historic-1", programCode: "TEST-A",
    companyName: "Empresa sintética", jobTitle: "Vacante sintética", status: "GRANTED", canGrant: false,
  }] }).mockResolvedValueOnce({ applications: [] });
  const put = vi.spyOn(apiClient, "put").mockResolvedValue({ status: "REVOKED" });
  render(<AcademicGradeConsents enrollmentId="all" />);
  expect(await screen.findByText("Código de carrera TEST-A")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Revocar autorización" }));
  expect(await screen.findByText(/No hay postulaciones disponibles/)).toBeInTheDocument();
  expect(get).toHaveBeenCalledTimes(2);
  expect(put).toHaveBeenCalledWith(
    "/profile/student/academic-enrollments/historic-1/grade-consents/app-1",
    { granted: false }, expect.objectContaining({ auth: "required" }),
  );
});

it("consulta el expediente bajo demanda y descarta valores al resultado de una nueva consulta", async () => {
  const user = userEvent.setup();
  const post = vi.spyOn(apiClient, "post").mockResolvedValueOnce({ rows: [{
    applicationId: "app-1", programName: "Carrera A", value: "0", scaleCode: "TEST-X", academicPeriod: "TEST-P",
  }] }).mockResolvedValueOnce({ rows: [] });
  render(<AuthorizedGrades jobId="job-1" candidates={[{ id: "app-1", name: "Persona sintética" }]} />);
  expect(post).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Consultar promedios autorizados" }));
  expect(await screen.findByText("Carrera A · 0 · TEST-X · TEST-P")).toBeInTheDocument();
  expect(post).toHaveBeenCalledWith("/company/jobs/job-1/academic-grades/query",
    { applicationIds: ["app-1"] }, expect.objectContaining({ auth: "required" }));
  await user.click(screen.getByRole("button", { name: "Actualizar promedios autorizados" }));
  expect(await screen.findByText(/No hay promedios disponibles/)).toBeInTheDocument();
  expect(screen.queryByText(/TEST-X/)).not.toBeInTheDocument();
});
