import { apiClient, ApiError } from "@/lib/api";

export const COMPANY_NOTIFICATIONS_PATH = "/company-notifications";
export const COMPANY_SETTINGS_PATH = "/company-settings";
const ENDPOINT = "/notifications";

export interface CompanyNotification {
  id: string;
  type: string;
  message: string;
  isRead: boolean;
  createdAt: string | null;
  jobId: string | null;
  applicationId: string | null;
}

export interface CompanyNotificationInbox {
  notifications: CompanyNotification[];
  unreadCount: number;
}

function safeId(value: unknown): string | null {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(value.trim())
    ? value.trim()
    : null;
}

export function parseCompanyNotification(value: unknown): CompanyNotification {
  if (
    !value ||
    typeof value !== "object" ||
    !("id" in value) ||
    !("message" in value) ||
    !("isRead" in value) ||
    typeof value.id !== "string" ||
    typeof value.message !== "string" ||
    typeof value.isRead !== "boolean"
  ) {
    throw new ApiError({
      kind: "invalid_response",
      message: "No se pudo interpretar el aviso recibido.",
    });
  }
  const metadata =
    "metadata" in value && value.metadata && typeof value.metadata === "object"
      ? (value.metadata as Record<string, unknown>)
      : {};
  return {
    id: value.id,
    type: "type" in value && typeof value.type === "string" ? value.type : "SYSTEM",
    message: value.message,
    isRead: value.isRead,
    createdAt: "createdAt" in value && typeof value.createdAt === "string" ? value.createdAt : null,
    jobId: safeId(metadata.jobId),
    applicationId: safeId(metadata.applicationId),
  };
}

export function resolveCompanyNotificationHref(item: CompanyNotification): string | null {
  if (item.type === "COMPANY_IDENTITY_CHANGE") return "/company-profile#identity-changes";
  if (item.type === "NEW_APPLICANT" && item.jobId) {
    if (item.applicationId) {
      return `/company-vacancies/${encodeURIComponent(item.jobId)}/applicants/${encodeURIComponent(item.applicationId)}`;
    }
    return `/company-vacancies/${encodeURIComponent(item.jobId)}/applicants`;
  }
  if (item.type === "VACANCY_STATUS" && item.jobId) {
    return `/company-vacancies/${encodeURIComponent(item.jobId)}`;
  }
  return null;
}

export async function getCompanyNotificationInbox(
  signal: AbortSignal,
): Promise<CompanyNotificationInbox> {
  const result = await apiClient.get<{ notifications: unknown[]; unreadCount: number }>(ENDPOINT, {
    auth: "required",
    signal,
  });
  if (
    !Array.isArray(result?.notifications) ||
    !Number.isInteger(result.unreadCount) ||
    result.unreadCount < 0
  ) {
    throw new ApiError({
      kind: "invalid_response",
      message: "No se pudo interpretar el buzón empresarial.",
    });
  }
  return {
    notifications: result.notifications.map(parseCompanyNotification),
    unreadCount: result.unreadCount,
  };
}

export async function getCompanyNotification(notificationId: string, signal: AbortSignal): Promise<CompanyNotification> {
  const raw = await apiClient.get<unknown>(`${ENDPOINT}/${encodeURIComponent(notificationId)}`, {
    auth: "required",
    signal,
  });
  return parseCompanyNotification(raw);
}

export async function resolveCompanyNotificationDestination(
  notificationId: string,
  signal: AbortSignal,
): Promise<{ notification: CompanyNotification; href: string }> {
  const item = await getCompanyNotification(notificationId, signal);
  const href = resolveCompanyNotificationHref(item);
  if (!href) {
    throw new ApiError({
      kind: "http",
      status: 404,
      code: "NOTIFICATION_DESTINATION_UNAVAILABLE",
      message: "Este aviso no tiene un recurso asociado disponible.",
    });
  }
  return { notification: item, href };
}

export function markCompanyNotificationRead(notificationId: string, signal: AbortSignal) {
  return apiClient.patch<{ id: string; isRead: true }>(
    `${ENDPOINT}/${encodeURIComponent(notificationId)}/read`,
    undefined,
    { auth: "required", signal },
  );
}

export function markAllCompanyNotificationsRead(signal: AbortSignal) {
  return apiClient.patch<{ updatedCount: number }>(`${ENDPOINT}/read-all`, undefined, {
    auth: "required",
    signal,
  });
}
