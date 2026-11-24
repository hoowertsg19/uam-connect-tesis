import { apiClient } from "@/lib/api";
import type { ApplicationStatus } from "@/types/api";
import type { DashboardJob } from "./dashboard-api";
import type { InternshipApplyOptions } from "./internship-types";

export const JOBS_PATH = "/student-vacancies";
export const jobViews = ["explore", "recommended", "saved"] as const;
export type JobView = (typeof jobViews)[number];
export const modalityLabels = { ON_SITE: "Presencial", HYBRID: "Híbrida", REMOTE: "Remota" } as const;
export const typeLabels = { VACANCY: "Empleo", INTERNSHIP: "Pasantía" } as const;
export const sortLabels = { recent: "Más recientes", closing: "Próximas a cerrar", saved: "Recién guardadas" } as const;
export const dateLabels = { "0": "Cualquier fecha", "1": "Últimas 24 horas", "7": "Últimos 7 días", "30": "Últimos 30 días" } as const;
const textFilters = ["search", "location", "career", "sector"] as const;

export interface ParticipantJob extends Partial<DashboardJob> {
  id: string;
  title: string;
  saved: boolean;
  unavailable?: boolean;
  hasApplied?: boolean;
  jobVersionId?: string | null;
  myApplicationId?: string | null;
  myApplicationStatus?: ApplicationStatus | null;
  status?: "OPEN" | "PAUSED" | "CLOSED" | "ARCHIVED" | "PENDING_APPROVAL" | "DRAFT" | "REJECTED";
  sector?: string | null;
  targetCareers?: string[] | null;
  publishedAt?: string | null;
  createdAt?: string | null;
  applicationDeadline?: string | null;
  benefitsConditions?: string | null;
  offersSalary?: boolean;
  salaryRange?: string | null;
  capacity?: { isAcceptingApplications: boolean; availableSlots?: number };
  matchReasons?: string[];
  matchedSkills?: string[];
  internship?: InternshipApplyOptions;
}

interface Pagination {
  page: number;
  total: number;
  totalPages: number;
  limit: number;
}
export interface JobPage {
  jobs: ParticipantJob[];
  pagination: Pagination;
  filters?: { careers: string[]; sectors: string[] };
}

export function parseJobQuery(raw: Pick<URLSearchParams, "get">) {
  const candidate = raw.get("view");
  const view: JobView = candidate === "recommended" || candidate === "saved" ? candidate : "explore";
  const params = new URLSearchParams();
  if (view !== "explore") params.set("view", view);
  if (view !== "recommended") {
    const companyProfileId = raw.get("companyProfileId");
    if (companyProfileId && /^[a-zA-Z0-9_-]{1,100}$/.test(companyProfileId)) {
      params.set("companyProfileId", companyProfileId);
    }
    for (const key of textFilters) {
      const value = raw.get(key)?.trim().slice(0, 200);
      if (value) params.set(key, value);
    }
    const allowed = {
      modality: Object.keys(modalityLabels),
      opportunityType: Object.keys(typeLabels),
      sort: view === "saved" ? Object.keys(sortLabels) : ["recent", "closing"],
      publishedWithinDays: ["1", "7", "30"],
      acceptingOnly: ["true", "false"],
    };
    for (const [key, options] of Object.entries(allowed)) {
      const value = raw.get(key);
      if (value && options.includes(value)) params.set(key, value);
    }
  }
  const rawPage = raw.get("page") ?? "";
  const page = /^\d{1,7}$/.test(rawPage) && Number(rawPage) <= 1000000
    ? Math.max(1, Number(rawPage)) : 1;
  if (page > 1) params.set("page", String(page));
  return { view, params, page };
}

export function jobsHref(params = new URLSearchParams()) {
  const query = params.toString();
  return query ? `${JOBS_PATH}?${query}` : JOBS_PATH;
}

export function jobHref(id: string, query = "") {
  return `${JOBS_PATH}/${encodeURIComponent(id)}${query ? `?${query}` : ""}`;
}

export function getJobPage(query: string, signal: AbortSignal) {
  const { view, params } = parseJobQuery(new URLSearchParams(query));
  params.set("limit", "5");
  if (view === "recommended") params.delete("view");
  const endpoint = view === "recommended" ? "recommended" : "catalog";
  return apiClient.get<JobPage>(`/participants/jobs/${endpoint}?${params}`, { auth: "required", signal });
}

export function getJobDetail(id: string, signal: AbortSignal) {
  return apiClient.get<ParticipantJob>(`/participants/jobs/${encodeURIComponent(id)}`, { auth: "required", signal });
}

const dateFormat = new Intl.DateTimeFormat("es-NI", { dateStyle: "long", timeZone: "America/Managua" });

export function dateLabel(value: string | null | undefined) {
  if (!value || !Number.isFinite(Date.parse(value))) return null;
  return dateFormat.format(new Date(value));
}
