import { buildApiUrl } from "@/lib/api/config";
import { apiClient } from "@/lib/api";
import { JOBS_PATH, type JobPage } from "./job-catalog-api";

export interface CompanySubscription {
  following: boolean;
  notificationsEnabled: boolean;
}

export interface PublicCompany extends JobPage {
  company: { id: string; name: string; description: string; sector: string | null; location: string | null; logoUrl: string | null };
  subscription: CompanySubscription;
  metrics: { followers: number; publishedVacancies: number; completedProcesses: number; processesWithSelection: number; selectionRate: number | null };
  gallery: Array<{ id: string; url: string; caption: string | null }>;
}

export function companyHref(id: string, params: URLSearchParams) {
  const query = params.toString();
  return `${JOBS_PATH}/companies/${encodeURIComponent(id)}${query ? `?${query}` : ""}`;
}

export function getPublicCompany(id: string, query: string, signal: AbortSignal) {
  return apiClient.get<PublicCompany>(`/participants/companies/${encodeURIComponent(id)}?${query}`, { auth: "required", signal });
}

export function updateCompanyFollow(id: string, update: { following: boolean } | { notificationsEnabled: boolean }, signal: AbortSignal) {
  return apiClient.put<CompanySubscription & { followers: number }>(
    `/participants/companies/${encodeURIComponent(id)}/follow`, update, { auth: "required", signal },
  );
}

export function publicImageUrl(value: string | null) {
  if (!value) return null;
  if (/^\/api\/media\/public\/[a-f0-9-]{36}$/.test(value)) return buildApiUrl(value.slice(4));
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}
