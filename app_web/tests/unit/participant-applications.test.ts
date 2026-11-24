import { describe, expect, it, vi } from "vitest";
import { apiClient, ApiError } from "@/lib/api";
import {
  applyToVacancy, applicationHref, downloadApplicationDocument, getApplicationAttempt,
  getApplications, isUncertainApplicationError, reconcileApplicationAttempt, withdrawApplication,
} from "@/features/participant/applications-api";

vi.mock("@/lib/api", async (original) => ({
  ...await original<typeof import("@/lib/api")>(),
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), getPrivateCv: vi.fn() },
}));

const signal = new AbortController().signal;
const intent = { id: "c49a4e0d-c301-49b7-89cd-834a53a33851", versionId: "c49a4e0d-c301-49b7-89cd-834a53a33852" };

describe("Contratos de postulaciones del participante", () => {
  it("envía exactamente una fuente de CV con la misma intención y versión al reintentar", async () => {
    const file = new File(["%PDF-1.7"], "cv.pdf", { type: "application/pdf" });
    await applyToVacancy("vacante", intent, { file }, signal);
    await applyToVacancy("vacante", intent, { file }, signal);
    for (const [path, body, options] of vi.mocked(apiClient.post).mock.calls) {
      expect(path).toBe("/participants/jobs/vacante/apply");
      expect(Array.from((body as FormData).entries())).toEqual([
        ["idempotencyId", intent.id], ["jobVersionId", intent.versionId], ["cv", file],
      ]);
      expect(options).toEqual({ auth: "required", signal });
    }
    await applyToVacancy("vacante", intent, { documentId: "propio" }, signal);
    expect(apiClient.post).toHaveBeenLastCalledWith("/participants/jobs/vacante/apply",
      { idempotencyId: intent.id, jobVersionId: intent.versionId, cvDocumentId: "propio" }, { auth: "required", signal });
  });

  it("consulta una intención y reconcilia con su versión original", async () => {
    await getApplicationAttempt("vacante", intent, signal);
    await reconcileApplicationAttempt("vacante", intent, signal);
    expect(apiClient.get).toHaveBeenLastCalledWith(
      `/participants/application-attempts/${intent.id}?jobId=vacante`, { auth: "required", signal });
    expect(apiClient.post).toHaveBeenLastCalledWith(
      `/participants/application-attempts/${intent.id}/reconcile`,
      { jobId: "vacante", jobVersionId: intent.versionId }, { auth: "required", signal });
    expect(isUncertainApplicationError(new ApiError({ kind: "timeout", message: "" }))).toBe(true);
    expect(isUncertainApplicationError(new ApiError({ kind: "http", status: 409, code: "APPLICATION_ATTEMPT_PENDING", message: "" }))).toBe(true);
    expect(isUncertainApplicationError(new ApiError({ kind: "http", status: 409, code: "JOB_VERSION_CHANGED", message: "" }))).toBe(false);
  });

  it("descarta referencias privadas y usa rutas Bearer de descarga y retirada", async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce([{
      id: "mi/id", jobId: "trabajo", status: "PENDING", appliedAt: "2026-11-18",
      appliedCvUrl: "private/storage/key", userId: "cuenta",
      cvDocument: { id: "cv", originalName: "mio.pdf", storageKey: "private/storage/key" },
      job: { title: "Vacante", status: "OPEN", companyProfile: { companyName: "Empresa" }, applications: [{ id: "otro" }] },
      jobVersion: { title: "Versión publicada" },
    }]);
    const [row] = await getApplications(signal);
    if (!row) throw new Error('Falta la postulación de prueba.');
    expect(row).toMatchObject({ id: "mi/id", job: { title: "Vacante", companyName: "Empresa" }, versionTitle: "Versión publicada", hasCv: true });
    expect(JSON.stringify(row)).not.toMatch(/private\/storage|userId|otro/);
    expect(applicationHref(row.id)).toBe("/student-applications/mi%2Fid");
    await downloadApplicationDocument(row.id, "cv/a", signal);
    vi.mocked(apiClient.patch).mockResolvedValueOnce({ status: "WITHDRAWN" });
    await withdrawApplication(row.id, signal);
    expect(apiClient.getPrivateCv).toHaveBeenCalledWith("/participants/applications/mi%2Fid/documents/cv%2Fa", signal);
    expect(apiClient.patch).toHaveBeenCalledWith("/participants/applications/mi%2Fid/withdraw",
      { confirmPermanentWithdrawal: true }, { auth: "required", signal });
  });
});
