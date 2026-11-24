import { afterEach, describe, expect, it, vi } from "vitest";

import {
  getAllowedCompanyTransitions,
  parseCompanyNotification,
  resolveCompanyNotificationHref,
  triggerBlobDownload,
} from "@/features/company";
import { ApiClient } from "@/lib/api";

describe("M06 — Contratos RN-05, notificaciones empresariales y descargas privadas", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("aplica estrictamente RN-05 sin estado INTERVIEW ni saltos directos", () => {
    expect(getAllowedCompanyTransitions("PENDING")).toEqual(["REVIEWING"]);
    expect(getAllowedCompanyTransitions("REVIEWING")).toEqual(["ACCEPTED", "REJECTED"]);
    expect(getAllowedCompanyTransitions("ACCEPTED")).toEqual([]);
    expect(getAllowedCompanyTransitions("REJECTED")).toEqual([]);
    expect(getAllowedCompanyTransitions("WITHDRAWN")).toEqual([]);
  });

  it("resuelve enlaces defensivamente sin generar rutas con undefined", () => {
    const withApp = parseCompanyNotification({
      id: "n-1",
      type: "NEW_APPLICANT",
      message: "Nueva postulación",
      isRead: false,
      metadata: { jobId: "job_123", applicationId: "app_456" },
    });
    expect(resolveCompanyNotificationHref(withApp)).toBe(
      "/company-vacancies/job_123/applicants/app_456",
    );

    const jobOnly = parseCompanyNotification({
      id: "n-2",
      type: "NEW_APPLICANT",
      message: "Nueva postulación",
      isRead: false,
      metadata: { jobId: "job_123" },
    });
    expect(resolveCompanyNotificationHref(jobOnly)).toBe(
      "/company-vacancies/job_123/applicants",
    );

    const vacancyStatus = parseCompanyNotification({
      id: "n-3",
      type: "VACANCY_STATUS",
      message: "Vacante aprobada",
      isRead: true,
      metadata: { jobId: "job_999" },
    });
    expect(resolveCompanyNotificationHref(vacancyStatus)).toBe("/company-vacancies/job_999");

    const incomplete = parseCompanyNotification({
      id: "n-4",
      type: "NEW_APPLICANT",
      message: "Aviso sin metadatos",
      isRead: false,
      metadata: {},
    });
    expect(resolveCompanyNotificationHref(incomplete)).toBeNull();
  });

  it("soporta envelopes { success: true, message } sin data y getPrivateXlsx en ApiClient", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, message: "Foto eliminada." }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(new Uint8Array([80, 75, 3, 4]), {
          status: 200,
          headers: {
            "Content-Type":
              "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const client = new ApiClient({ getToken: () => "company-jwt" });
    await expect(client.delete("/company/profile/picture", { auth: "required" })).resolves.toBeUndefined();

    const controller = new AbortController();
    const xlsx = await client.getPrivateXlsx("/company/reports/export", controller.signal);
    expect(xlsx.size).toBe(4);
    const [, xlsxInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(xlsxInit.credentials).toBe("omit");
    expect(xlsxInit.redirect).toBe("error");
  });

  it("garantiza exactamente una llamada a URL.revokeObjectURL por descarga Blob", () => {
    const createMock = vi.fn(() => "blob:company-test");
    const revokeMock = vi.fn();
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    Object.defineProperty(URL, "createObjectURL", { value: createMock, configurable: true, writable: true });
    Object.defineProperty(URL, "revokeObjectURL", { value: revokeMock, configurable: true, writable: true });
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    try {
      triggerBlobDownload(new Blob(["xlsx"], { type: "application/octet-stream" }), "reporte.xlsx");

      expect(createMock).toHaveBeenCalledTimes(1);
      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(revokeMock).toHaveBeenCalledTimes(1);
      expect(revokeMock).toHaveBeenCalledWith("blob:company-test");
    } finally {
      Object.defineProperty(URL, "createObjectURL", { value: originalCreate, configurable: true, writable: true });
      Object.defineProperty(URL, "revokeObjectURL", { value: originalRevoke, configurable: true, writable: true });
    }
  });
});
