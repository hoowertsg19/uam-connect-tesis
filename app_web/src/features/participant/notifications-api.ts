import { apiClient, ApiError } from "@/lib/api";
import { applicationHref } from "./applications-api";
import { getJobDetail, jobHref } from "./job-catalog-api";

export const NOTIFICATIONS_PATH = "/student-notifications";
export const NOTIFICATION_PREFERENCES_PATH = "/student-notification-preferences";
export const SETTINGS_PATH = "/student-settings";
export const PROFESSIONAL_PREFERENCES_PATH = "/student-preferences";
export const ACCOUNT_PATH = "/student-account";
const endpoint = "/notifications";

export interface ParticipantNotification {
  id: string;
  type: string;
  message: string;
  isRead: boolean;
  createdAt: string | null;
  applicationId: string | null;
  jobId: string | null;
}
export interface NotificationInbox {
  notifications: ParticipantNotification[];
  unreadCount: number;
}
export interface NotificationPreferences {
  applicationUpdates: boolean;
  applicationEmail: boolean;
}

function destinationId(value: unknown) {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(value) ? value : null;
}

function notification(value: unknown): ParticipantNotification {
  if (!value || typeof value !== "object" || !("id" in value) || !("message" in value) || !("isRead" in value) ||
      typeof value.id !== "string" || typeof value.message !== "string" || typeof value.isRead !== "boolean") {
    throw new ApiError({ kind: "invalid_response", message: "No se pudo interpretar el aviso recibido." });
  }
  const metadata = "metadata" in value && value.metadata && typeof value.metadata === "object" ? value.metadata : {};
  return {
    id: value.id, message: value.message, isRead: value.isRead,
    type: "type" in value && typeof value.type === "string" ? value.type : "GENERIC",
    createdAt: "createdAt" in value && typeof value.createdAt === "string" ? value.createdAt : null,
    applicationId: destinationId("applicationId" in metadata ? metadata.applicationId : null),
    jobId: destinationId("jobId" in metadata ? metadata.jobId : null),
  };
}

export async function getNotificationInbox(signal: AbortSignal): Promise<NotificationInbox> {
  const result = await apiClient.get<{ notifications: unknown[]; unreadCount: number }>(endpoint, { auth: "required", signal });
  if (!Array.isArray(result?.notifications) || !Number.isInteger(result.unreadCount) || result.unreadCount < 0) {
    throw new ApiError({ kind: "invalid_response", message: "No se pudo interpretar el buzón recibido." });
  }
  return { notifications: result.notifications.map(notification), unreadCount: result.unreadCount };
}

export function notificationDestination(item: ParticipantNotification) {
  if (item.type === "APPLICATION_STATUS" && destinationId(item.applicationId)) return applicationHref(item.applicationId!);
  if (item.type === "COMPANY_NEW_JOB" && destinationId(item.jobId)) return jobHref(item.jobId!);
  return null;
}

export async function resolveNotification(id: string, signal: AbortSignal) {
  const item = notification(await apiClient.get<unknown>(`${endpoint}/${encodeURIComponent(id)}`, { auth: "required", signal }));
  const href = notificationDestination(item);
  if (!href) throw new ApiError({
    kind: "http", status: 404, code: "NOTIFICATION_DESTINATION_UNAVAILABLE",
    message: "Este aviso no tiene un destino disponible.",
  });
  // El endpoint del aviso autoriza la postulación. El detalle de vacante comprueba su disponibilidad actual.
  if (item.type === "COMPANY_NEW_JOB" && item.jobId) await getJobDetail(item.jobId, signal);
  return { notification: item, href };
}

export function markNotificationRead(id: string, signal: AbortSignal) {
  return apiClient.patch<{ id: string; isRead: true }>(`${endpoint}/${encodeURIComponent(id)}/read`, undefined, { auth: "required", signal });
}

export function markAllNotificationsRead(signal: AbortSignal) {
  return apiClient.patch<{ updatedCount: number }>(`${endpoint}/read-all`, undefined, { auth: "required", signal });
}

export function getNotificationPreferences(signal: AbortSignal) {
  return apiClient.get<NotificationPreferences>(`${endpoint}/preferences`, { auth: "required", signal });
}

export function saveNotificationPreferences(changes: Partial<NotificationPreferences>, signal: AbortSignal) {
  return apiClient.patch<NotificationPreferences>(`${endpoint}/preferences`, changes, { auth: "required", signal });
}
