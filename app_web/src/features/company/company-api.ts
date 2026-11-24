import { apiClient } from "@/lib/api";
import type {
  ApplicationStatus,
  CompanyDashboardData,
  CompanyGalleryData,
  CompanyGalleryPhoto,
  CompanyNotificationPreferences,
  CompanyProfileDetail,
  CompanyProfileUpdatePayload,
} from "@/types/company";

export const COMPANY_LOGO_MAX_BYTES = 2 * 1024 * 1024;
export const COMPANY_GALLERY_MAX_PHOTOS = 8;
export const COMPANY_GALLERY_MAX_CAPTION = 120;
export const COMPANY_ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png"]);

export interface CompanyDashboardDay {
  date: string;
  count: number;
}

export function getCompanyDashboardActivity(signal: AbortSignal): Promise<{ days: CompanyDashboardDay[] }> {
  return apiClient.get("/company/dashboard/activity", { auth: "required", signal });
}

export type DashboardCandidateFilter =
  | ""
  | Extract<ApplicationStatus, "PENDING" | "REVIEWING" | "ACCEPTED" | "REJECTED">;

export function getCompanyDashboard(
  params: { candidatesPage?: number; candidateStatus?: DashboardCandidateFilter },
  signal: AbortSignal,
): Promise<CompanyDashboardData> {
  const search = new URLSearchParams();
  if (params.candidatesPage && params.candidatesPage > 1) {
    search.set("candidatesPage", String(params.candidatesPage));
  }
  if (params.candidateStatus) {
    search.set("candidateStatus", params.candidateStatus);
  }
  const qs = search.toString();
  return apiClient.get<CompanyDashboardData>(`/company/dashboard${qs ? `?${qs}` : ""}`, {
    auth: "required",
    signal,
  });
}

export function getCompanyProfile(signal: AbortSignal): Promise<CompanyProfileDetail> {
  return apiClient.get<CompanyProfileDetail>("/company/profile", {
    auth: "required",
    signal,
  });
}

export function updateCompanyProfile(
  payload: CompanyProfileUpdatePayload,
  revision: number,
  signal: AbortSignal,
): Promise<Pick<CompanyProfileDetail, keyof CompanyProfileUpdatePayload | "revision">> {
  return apiClient.patch("/company/profile", payload, {
    auth: "required",
    headers: { "X-Company-Profile-Revision": String(revision) },
    signal,
  });
}

export function uploadCompanyLogo(
  file: File,
  signal: AbortSignal,
): Promise<{ profilePictureUrl: string }> {
  const formData = new FormData();
  formData.append("image", file);
  return apiClient.post<{ profilePictureUrl: string }>("/company/profile/picture", formData, {
    auth: "required",
    signal,
  });
}

export function deleteCompanyLogo(signal: AbortSignal): Promise<void> {
  return apiClient.delete<void>("/company/profile/picture", {
    auth: "required",
    signal,
  });
}

export function getCompanyGallery(signal: AbortSignal): Promise<CompanyGalleryData> {
  return apiClient.get<CompanyGalleryData>("/company/profile/gallery", {
    auth: "required",
    signal,
  });
}

export function addCompanyGalleryPhoto(
  file: File,
  caption: string,
  signal: AbortSignal,
): Promise<CompanyGalleryPhoto> {
  const formData = new FormData();
  formData.append("image", file);
  formData.append("caption", caption.trim());
  return apiClient.post<CompanyGalleryPhoto>("/company/profile/gallery", formData, {
    auth: "required",
    signal,
  });
}

export function deleteCompanyGalleryPhoto(
  photoId: string,
  signal: AbortSignal,
): Promise<void> {
  return apiClient.delete<void>(`/company/profile/gallery/${encodeURIComponent(photoId)}`, {
    auth: "required",
    signal,
  });
}

export function getCompanyNotificationPreferences(
  signal: AbortSignal,
): Promise<CompanyNotificationPreferences> {
  return apiClient.get<CompanyNotificationPreferences>("/company/notification-preferences", {
    auth: "required",
    signal,
  });
}

export function updateCompanyNotificationPreferences(
  changes: Partial<CompanyNotificationPreferences>,
  signal: AbortSignal,
): Promise<CompanyNotificationPreferences> {
  return apiClient.patch<CompanyNotificationPreferences>(
    "/company/notification-preferences",
    changes,
    { auth: "required", signal },
  );
}

export function verifyCurrentCompanyPassword(
  currentPassword: string,
  signal: AbortSignal,
): Promise<{ verified: boolean }> {
  return apiClient.post<{ verified: boolean }>(
    "/auth/verify-current-password",
    { currentPassword },
    { auth: "required", signal },
  );
}

export function updateCompanyPassword(
  payload: { currentPassword: string; newPassword: string },
  signal: AbortSignal,
): Promise<{ updated?: boolean; requiresLogin?: boolean }> {
  return apiClient.patch<{ updated?: boolean; requiresLogin?: boolean }>(
    "/auth/update-password",
    payload,
    { auth: "required", signal },
  );
}
