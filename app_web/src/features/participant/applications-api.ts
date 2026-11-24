import type { CvMetadata } from "@/lib/cv-file";
import { apiClient, type ApiError } from "@/lib/api";
import type { ApplicationStatus } from "@/types/api";

export const APPLICATIONS_PATH = "/student-applications";
const applicationsEndpoint = "/participants/applications";
const jobEndpoint = "/participants/jobs";
const attemptsEndpoint = "/participants/application-attempts";

export const applicationStatuses: Record<ApplicationStatus, string> = {
  PENDING: "Enviada", REVIEWING: "En revisión", ACCEPTED: "Aceptada",
  REJECTED: "No seleccionada", WITHDRAWN: "Retirada",
};

export function applicationHref(id: string) {
  return `${APPLICATIONS_PATH}/${encodeURIComponent(id)}`;
}

export interface ApplicationDocument extends CvMetadata { sha256: string }

interface ApplicationRow {
  id: string;
  jobId: string;
  status: ApplicationStatus;
  appliedAt: string;
  withdrawnAt?: string | null;
  appliedCvUrl?: string | null;
  cvDocument?: ApplicationDocument | null;
  internshipEnabled?: boolean;
  job: { title: string; status: string; companyProfile?: { companyName?: string | null } | null } | null;
  jobVersion: { title: string } | null;
}

function participantApplication(row: ApplicationRow) {
  return {
    id: row.id, jobId: row.jobId, status: row.status, appliedAt: row.appliedAt,
    withdrawnAt: row.withdrawnAt, versionTitle: row.jobVersion?.title,
    job: row.job ? { title: row.job.title, status: row.job.status, companyName: row.job.companyProfile?.companyName } : null,
    hasCv: Boolean(row.cvDocument || row.appliedCvUrl),
    ...(row.internshipEnabled ? { internshipEnabled: true } : {}),
  };
}

export type ParticipantApplication = ReturnType<typeof participantApplication>;

export async function getApplications(signal: AbortSignal) {
  const rows = await apiClient.get<ApplicationRow[]>(applicationsEndpoint, { auth: "required", signal });
  return rows.map(participantApplication);
}

export function applicationTitle(application: ParticipantApplication) {
  return application.versionTitle || application.job?.title || "Oportunidad";
}

export interface ApplicationEvent {
  id: string;
  eventType: string;
  createdAt: string;
  actor: { role: string };
  fromStatus: ApplicationStatus | null;
  toStatus: ApplicationStatus | null;
  reason?: string;
  previousCvDocumentId?: string;
  newCvDocumentId?: string;
}

interface ApplicationHistory {
  events: ApplicationEvent[];
  documents: ApplicationDocument[];
  jobVersion: { versionNumber: number } | null;
}

export function getApplicationHistory(id: string, signal: AbortSignal) {
  return apiClient.get<ApplicationHistory>(`${applicationsEndpoint}/${encodeURIComponent(id)}/history`, { auth: "required", signal });
}

export function downloadApplicationDocument(id: string, documentId: string | undefined, signal: AbortSignal) {
  const path = `${applicationsEndpoint}/${encodeURIComponent(id)}`;
  const suffix = documentId ? `documents/${encodeURIComponent(documentId)}` : "cv";
  return apiClient.getPrivateCv(`${path}/${suffix}`, signal);
}

export async function withdrawApplication(id: string, signal: AbortSignal) {
  const row = await apiClient.patch<ApplicationRow>(`${applicationsEndpoint}/${encodeURIComponent(id)}/withdraw`,
    { confirmPermanentWithdrawal: true }, { auth: "required", signal });
  return { status: row.status, withdrawnAt: row.withdrawnAt };
}

export async function replaceApplicationCv(id: string, source: CvSource, signal: AbortSignal) {
  const body = "documentId" in source ? { cvDocumentId: source.documentId } : new FormData();
  if (body instanceof FormData && "file" in source) body.set("cv", source.file);
  const row = await apiClient.patch<ApplicationRow>(
    `${applicationsEndpoint}/${encodeURIComponent(id)}/cv`, body, { auth: "required", signal },
  );
  return { status: row.status, withdrawnAt: row.withdrawnAt, hasCv: Boolean(row.cvDocument || row.appliedCvUrl) };
}

export type CvSource = { file: File } | { documentId: string };
export type ApplicationIntent = { id: string; versionId: string; enrollmentId?: string };

export function getProfileCvDocument(signal: AbortSignal) {
  return apiClient.get<{ currentCvDocumentId: string | null }>("/profile/student", { auth: "required", signal });
}

interface ApplyResult {
  applicationId: string;
  status: ApplicationStatus;
}

export function applyToVacancy(jobId: string, intent: ApplicationIntent, source: CvSource, signal: AbortSignal) {
  const fields = { idempotencyId: intent.id, jobVersionId: intent.versionId,
    ...(intent.enrollmentId ? { internshipEnrollmentId: intent.enrollmentId } : {}) };
  const path = `${jobEndpoint}/${encodeURIComponent(jobId)}/apply`;
  const options = { auth: "required", signal } as const;
  if ("documentId" in source) {
    return apiClient.post<ApplyResult>(path, { ...fields, cvDocumentId: source.documentId }, options);
  }
  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) body.set(name, value);
  body.set("cv", source.file);
  return apiClient.post<ApplyResult>(path, body, options);
}

export type AttemptResult =
  | { state: "SUCCEEDED"; applicationId: string }
  | { state: "PENDING" | "UNKNOWN" | "FAILED"; errorCode?: string };

export function getApplicationAttempt(jobId: string, intent: ApplicationIntent, signal: AbortSignal) {
  const query = new URLSearchParams({ jobId });
  return apiClient.get<AttemptResult>(`${attemptsEndpoint}/${intent.id}?${query}`, { auth: "required", signal });
}

export function reconcileApplicationAttempt(jobId: string, intent: ApplicationIntent, signal: AbortSignal) {
  return apiClient.post<AttemptResult>(`${attemptsEndpoint}/${intent.id}/reconcile`,
    { jobId, jobVersionId: intent.versionId }, { auth: "required", signal });
}

export function isUncertainApplicationError(error: ApiError) {
  return ["network", "timeout", "invalid_response"].includes(error.kind) ||
    (error.status ?? 0) >= 500 ||
    ["APPLICATION_ATTEMPT_PENDING", "APPLICATION_ATTEMPT_FAILED", "IDEMPOTENCY_CONFLICT"].includes(error.code ?? "");
}
