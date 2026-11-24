import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "@/lib/api";
import {
  getNotificationInbox, notificationDestination, resolveNotification, saveNotificationPreferences,
  markNotificationRead, markAllNotificationsRead, getNotificationPreferences,
} from "@/features/participant/notifications-api";

vi.mock("@/lib/api", async (original) => ({
  ...await original<typeof import("@/lib/api")>(),
  apiClient: { get: vi.fn(), patch: vi.fn() },
}));
const signal = new AbortController().signal;

describe("Contratos reales de notificaciones", () => {
  beforeEach(() => { vi.mocked(apiClient.get).mockReset(); vi.mocked(apiClient.patch).mockReset(); });

  it("conserva solo los datos del buzón necesarios para la interfaz", async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({ unreadCount: 1, notifications: [{
      id: "notice", userId: "owner", type: "APPLICATION_STATUS", message: "En revisión",
      createdAt: "2026-11-18T12:00:00Z", isRead: false,
      metadata: { applicationId: "mine", securityPayload: "privado", url: "https://example.invalid" },
      recipient: "privado", lastError: "detalle interno",
    }] });
    const inbox = await getNotificationInbox(signal);
    expect(inbox.unreadCount).toBe(1);
    expect(inbox.notifications[0]).toEqual({
      id: "notice", type: "APPLICATION_STATUS", message: "En revisión", isRead: false,
      createdAt: "2026-11-18T12:00:00Z", applicationId: "mine", jobId: null,
    });
    expect(JSON.stringify(inbox)).not.toMatch(/privado|userId|recipient|lastError|example.invalid/);
  });

  it("utiliza exclusivamente destinos internos admitidos por los contratos", () => {
    const row = { id: "notice", type: "APPLICATION_STATUS", message: "Aviso", isRead: false, createdAt: null, applicationId: "mine", jobId: null };
    expect(notificationDestination(row)).toBe("/student-applications/mine");
    expect(notificationDestination({ ...row, applicationId: "../other" })).toBeNull();
    expect(notificationDestination({ ...row, type: "SYSTEM" })).toBeNull();
    expect(notificationDestination({ ...row, type: "COMPANY_NEW_JOB", jobId: "published" })).toBe("/student-vacancies/published");
  });

  it("resuelve la notificación con la autorización del servidor antes de abrir el destino", async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      id: "notice", type: "APPLICATION_STATUS", isRead: false, message: "Cambio",
      metadata: { applicationId: "mine" },
    });
    expect(await resolveNotification("notice", signal)).toMatchObject({ href: "/student-applications/mine" });
    expect(apiClient.get).toHaveBeenCalledWith("/notifications/notice", { auth: "required", signal });
    vi.mocked(apiClient.get).mockRejectedValueOnce(new Error("Denegado"));
    await expect(resolveNotification("foreign", signal)).rejects.toThrow("Denegado");
  });

  it("verifica disponibilidad de las vacantes y rechaza avisos sin destino válido", async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({ id: "n", type: "COMPANY_NEW_JOB", message: "Nueva", isRead: false, metadata: { jobId: "job" } })
      .mockResolvedValueOnce({ id: "job", status: "OPEN" });
    expect(await resolveNotification("n", signal)).toMatchObject({ href: "/student-vacancies/job" });
    expect(apiClient.get).toHaveBeenLastCalledWith("/participants/jobs/job", { auth: "required", signal });
    vi.mocked(apiClient.get).mockResolvedValueOnce({ id: "n", type: "SYSTEM", message: "Aviso", isRead: false, metadata: { url: "https://example.invalid" } });
    await expect(resolveNotification("n", signal)).rejects.toMatchObject({ code: "NOTIFICATION_DESTINATION_UNAVAILABLE" });
  });

  it("marca lecturas y persiste únicamente las preferencias que cambiaron", async () => {
    await markNotificationRead("a/b", signal);
    expect(apiClient.patch).toHaveBeenLastCalledWith("/notifications/a%2Fb/read", undefined, { auth: "required", signal });
    await markAllNotificationsRead(signal);
    expect(apiClient.patch).toHaveBeenLastCalledWith("/notifications/read-all", undefined, { auth: "required", signal });
    await getNotificationPreferences(signal);
    expect(apiClient.get).toHaveBeenLastCalledWith("/notifications/preferences", { auth: "required", signal });
    await saveNotificationPreferences({ applicationEmail: false }, signal);
    expect(apiClient.patch).toHaveBeenLastCalledWith("/notifications/preferences", { applicationEmail: false }, { auth: "required", signal });
  });
});
