import { apiClient } from "@/lib/api";
import type { JobModality, JobStatus, OpportunityType } from "@/types/company";

import type {
  VacancyApplicationStats,
  VacancyCapacitySnapshot,
  VacancyFormState,
  VacancyItem,
  VacancyQualityReviewResult,
} from "./types";

interface RawJobDto {
  id?: string;
  jobId?: string;
  title?: string;
  description?: string;
  requirements?: string | null;
  sector?: string | null;
  location?: string | null;
  modality?: JobModality;
  opportunityType?: OpportunityType;
  targetCareers?: string[];
  schedule?: string | null;
  contactDetails?: string | null;
  benefitsConditions?: string | null;
  applicationDeadline?: string | null;
  offersSalary?: boolean;
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryRange?: string | null;
  slotsAvailable?: number;
  applicationLimit?: number;
  status?: JobStatus;
  reactivationReviewRequired?: boolean;
  currentVersionId?: string | null;
  versionNumber?: number;
  publishedAt?: string | null;
  archivedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
  _count?: { applications?: number; versions?: number };
  applicationStats?: Partial<VacancyApplicationStats>;
  capacity?: Partial<VacancyCapacitySnapshot>;
}

function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return "";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toISOString().slice(0, 10);
}

export function fromJobApiDto(raw: RawJobDto): VacancyItem {
  const id = raw.id ?? raw.jobId ?? "";
  const slotsAvailable = typeof raw.slotsAvailable === "number" ? raw.slotsAvailable : 1;
  const applicationLimit =
    typeof raw.applicationLimit === "number"
      ? raw.applicationLimit
      : Math.max(25, slotsAvailable * 10);

  const stats: VacancyApplicationStats = {
    total: raw.applicationStats?.total ?? raw._count?.applications ?? 0,
    active: raw.applicationStats?.active ?? 0,
    pending: raw.applicationStats?.pending ?? 0,
    reviewing: raw.applicationStats?.reviewing ?? 0,
    accepted: raw.applicationStats?.accepted ?? 0,
    rejected: raw.applicationStats?.rejected ?? 0,
    withdrawn: raw.applicationStats?.withdrawn ?? 0,
  };

  const capacity: VacancyCapacitySnapshot = {
    slotsAvailable: raw.capacity?.slotsAvailable ?? slotsAvailable,
    applicationLimit: raw.capacity?.applicationLimit ?? applicationLimit,
    acceptedApplications: raw.capacity?.acceptedApplications ?? stats.accepted,
    availableSlots:
      raw.capacity?.availableSlots ?? Math.max(0, slotsAvailable - stats.accepted),
    remainingApplicationSlots:
      raw.capacity?.remainingApplicationSlots ??
      Math.max(0, applicationLimit - stats.active),
    capacityStatus: raw.capacity?.capacityStatus ?? "ACCEPTING",
    isAcceptingApplications:
      raw.capacity?.isAcceptingApplications ?? raw.status === "OPEN",
  };

  return {
    id,
    title: raw.title ?? "",
    description: raw.description ?? "",
    requirements: raw.requirements ?? "",
    sector: raw.sector ?? "",
    opportunityType: raw.opportunityType ?? "VACANCY",
    targetCareers: Array.isArray(raw.targetCareers) ? raw.targetCareers : [],
    location: raw.location ?? "",
    modality: raw.modality ?? "ON_SITE",
    offersSalary: Boolean(raw.offersSalary),
    salaryMin: typeof raw.salaryMin === "number" ? raw.salaryMin : null,
    salaryMax: typeof raw.salaryMax === "number" ? raw.salaryMax : null,
    salaryRange: raw.salaryRange ?? null,
    slotsAvailable,
    applicationLimit,
    schedule: raw.schedule ?? "",
    contactDetails: raw.contactDetails ?? "",
    benefitsConditions: raw.benefitsConditions ?? "",
    applicationDeadline: toDateInputValue(raw.applicationDeadline),
    status: raw.status ?? "DRAFT",
    currentVersionId: raw.currentVersionId ?? null,
    reactivationReviewRequired: raw.reactivationReviewRequired === true,
    versionNumber: raw.versionNumber ?? 0,
    publishedAt: raw.publishedAt ?? null,
    archivedAt: raw.archivedAt ?? null,
    createdAt: raw.createdAt ?? new Date().toISOString(),
    updatedAt: raw.updatedAt ?? new Date().toISOString(),
    versionsCount: raw._count?.versions ?? (raw.currentVersionId ? 1 : 0),
    applicationStats: stats,
    capacity,
  };
}

export interface VacancyApiPayload {
  title: string;
  description: string;
  requirements: string | null;
  sector: string | null;
  opportunityType: OpportunityType;
  targetCareers: string[];
  location: string | null;
  modality: JobModality;
  offersSalary: boolean;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryRange: string | null;
  slotsAvailable: number;
  applicationLimit: number;
  schedule: string | null;
  contactDetails: string | null;
  benefitsConditions: string | null;
  applicationDeadline: string | null;
}

export function serializeVacancyPayload(form: VacancyFormState): VacancyApiPayload {
  const offersSalary = Boolean(form.offersSalary);
  const salaryMin = offersSalary ? form.salaryMin : null;
  const salaryMax = offersSalary ? form.salaryMax : null;
  const salaryRange =
    offersSalary && form.salaryRange?.trim()
      ? form.salaryRange.trim()
      : offersSalary && salaryMin !== null && salaryMax !== null
        ? `USD ${salaryMin} - ${salaryMax}`
        : null;

  const deadlineIso = form.applicationDeadline.trim()
    ? new Date(`${form.applicationDeadline.trim()}T23:59:59.000Z`).toISOString()
    : null;

  return {
    title: form.title.trim(),
    description: form.description.trim(),
    requirements: form.requirements.trim() || null,
    sector: form.sector.trim() || null,
    opportunityType: form.opportunityType,
    targetCareers: form.targetCareers.map((item) => item.trim()).filter(Boolean),
    location: form.location.trim() || null,
    modality: form.modality,
    offersSalary,
    salaryMin,
    salaryMax,
    salaryRange,
    slotsAvailable: form.slotsAvailable,
    applicationLimit: form.applicationLimit,
    schedule: form.schedule.trim() || null,
    contactDetails: form.contactDetails.trim() || null,
    benefitsConditions: form.benefitsConditions.trim() || null,
    applicationDeadline: deadlineIso,
  };
}

export async function listCompanyJobs(
  status: JobStatus | "",
  signal: AbortSignal,
): Promise<VacancyItem[]> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : "";
  const raw = await apiClient.get<RawJobDto[]>(`/company/jobs${qs}`, {
    auth: "required",
    signal,
  });
  return Array.isArray(raw) ? raw.map(fromJobApiDto) : [];
}

export async function createCompanyJob(
  form: VacancyFormState,
  signal: AbortSignal,
): Promise<VacancyItem> {
  const raw = await apiClient.post<RawJobDto>(
    "/company/jobs",
    serializeVacancyPayload(form),
    { auth: "required", signal },
  );
  return fromJobApiDto(raw);
}

export async function saveDraftCompanyJob(
  form: VacancyFormState,
  jobId: string | undefined,
  signal: AbortSignal,
): Promise<VacancyItem> {
  const body = {
    ...(jobId ? { jobId } : {}),
    ...serializeVacancyPayload(form),
  };
  const raw = await apiClient.post<RawJobDto>("/company/jobs/drafts", body, {
    auth: "required",
    signal,
  });
  return fromJobApiDto(raw);
}

export async function publishDraftCompanyJob(
  jobId: string,
  form: VacancyFormState,
  signal: AbortSignal,
): Promise<VacancyItem> {
  const raw = await apiClient.post<RawJobDto>(
    `/company/jobs/${encodeURIComponent(jobId)}/publish`,
    serializeVacancyPayload(form),
    { auth: "required", signal },
  );
  return fromJobApiDto(raw);
}

export function reviewVacancyQuality(
  form: VacancyFormState,
  signal: AbortSignal,
): Promise<VacancyQualityReviewResult> {
  return apiClient.post<VacancyQualityReviewResult>(
    "/company/jobs/quality-review",
    serializeVacancyPayload(form),
    { auth: "required", signal },
  );
}

export async function reviseCompanyJob(
  jobId: string,
  reason: string,
  signal: AbortSignal,
): Promise<VacancyItem> {
  const raw = await apiClient.post<RawJobDto>(
    `/company/jobs/${encodeURIComponent(jobId)}/revise`,
    { reason: reason.trim() || "Revisión material solicitada por la empresa." },
    { auth: "required", signal },
  );
  return fromJobApiDto(raw);
}

export async function discardCompanyJobRevision(
  jobId: string,
  signal: AbortSignal,
): Promise<VacancyItem> {
  const raw = await apiClient.post<RawJobDto>(
    `/company/jobs/${encodeURIComponent(jobId)}/discard-revision`,
    {},
    { auth: "required", signal },
  );
  return fromJobApiDto(raw);
}

export function updateCompanyJobStatus(
  jobId: string,
  payload: { status: Extract<JobStatus, "OPEN" | "PAUSED" | "CLOSED" | "ARCHIVED">; reason?: string },
  signal: AbortSignal,
): Promise<{ jobId: string; status: JobStatus; archivedAt: string | null; updatedAt: string }> {
  return apiClient.patch<{
    jobId: string;
    status: JobStatus;
    archivedAt: string | null;
    updatedAt: string;
  }>(`/company/jobs/${encodeURIComponent(jobId)}/status`, payload, {
    auth: "required",
    signal,
  });
}

export function deleteDraftCompanyJob(
  jobId: string,
  signal: AbortSignal,
): Promise<{ jobId: string }> {
  return apiClient.delete<{ jobId: string }>(`/company/jobs/${encodeURIComponent(jobId)}`, {
    auth: "required",
    signal,
  });
}
