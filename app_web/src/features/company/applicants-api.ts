import type { CvMetadata } from "@/lib/cv-file";
import { apiClient } from "@/lib/api";
import type { InternshipCase } from "../participant/internship-types";
import type { ApplicationStatus, JobStatus, OpportunityType } from "@/types/company";

export interface CompanyJobApplicationItem {
  id: string;
  academicGradesEnabled?: boolean;
  internshipEnabled?: boolean;
  jobId: string;
  jobVersionId: string | null;
  cvDocumentId: string | null;
  status: ApplicationStatus;
  appliedCvUrl: string | null;
  appliedAt: string;
  withdrawnAt: string | null;
  updatedAt: string;
  jobVersion: { id: string; versionNumber: number } | null;
  cvDocument: (CvMetadata & { sha256: string }) | null;
  user: {
    id: string;
    email: string;
    role: "STUDENT" | "ALUMNI" | string;
    profilePictureUrl: string | null;
    studentProfile: {
      firstName: string;
      lastName: string;
      major: string;
      graduationYear: number | null;
      experience: string | null;
      skills: string[];
      preferredModalities: string[];
      preferredCity: string | null;
      availability: string | null;
      languages: Array<{ language?: string; level?: string }> | unknown;
    } | null;
  };
}

export interface CompanyJobApplicationsResponse {
  job: {
    id: string;
    title: string;
    status: JobStatus;
    opportunityType: OpportunityType;
    versionNumber: number;
  };
  totalApplications: number;
  applications: CompanyJobApplicationItem[];
}

export interface CompanyApplicationHistoryResponse {
  applicationId: string;
  jobVersion: {
    id: string;
    versionNumber: number;
    title: string;
  } | null;
  events: Array<{
    id: string;
    eventType: string;
    actor: { id: string | null; name: string; role: string };
    createdAt: string;
    fromStatus: ApplicationStatus | null;
    toStatus: ApplicationStatus | null;
    reason?: string;
    previousCvDocumentId?: string;
    newCvDocumentId?: string;
  }>;
  documents: Array<{
    id: string;
    originalName: string;
    sha256: string;
    byteSize: number;
  }>;
}

export type CompanyDecisionStatus = Extract<
  ApplicationStatus,
  "REVIEWING" | "ACCEPTED" | "REJECTED"
>;

export function getCompanyInternship(applicationId: string, signal: AbortSignal) {
  return apiClient.get<InternshipCase>(
    `/company/applications/${encodeURIComponent(applicationId)}/internship`, { auth: "required", signal },
  );
}

export function requestInternshipCancellation(applicationId: string, reason: string, signal: AbortSignal) {
  return apiClient.post(`/company/applications/${encodeURIComponent(applicationId)}/internship/cancellation-request`,
    { reason }, { auth: "required", signal });
}

export interface UpdateApplicationDecisionResponse {
  application: {
    id: string;
    jobId: string;
    status: ApplicationStatus;
    updatedAt: string;
  };
  notificationId: string | null;
  jobAutoClosed: boolean;
}

/**
 * Regla RN-05:
 * - PENDING -> únicamente REVIEWING
 * - REVIEWING -> ACCEPTED | REJECTED
 * - WITHDRAWN, ACCEPTED, REJECTED -> sin transiciones permitidas
 * - Prohibido INTERVIEW
 */
export function getAllowedCompanyTransitions(
  status: ApplicationStatus,
): readonly CompanyDecisionStatus[] {
  if (status === "PENDING") return ["REVIEWING"] as const;
  if (status === "REVIEWING") return ["ACCEPTED", "REJECTED"] as const;
  return [] as const;
}

export function getCompanyJobApplications(
  jobId: string,
  signal: AbortSignal,
): Promise<CompanyJobApplicationsResponse> {
  return apiClient.get<CompanyJobApplicationsResponse>(
    `/company/jobs/${encodeURIComponent(jobId)}/applications`,
    { auth: "required", signal },
  );
}

export function updateCompanyApplicationStatus(
  applicationId: string,
  status: CompanyDecisionStatus,
  signal: AbortSignal,
): Promise<UpdateApplicationDecisionResponse> {
  return apiClient.patch<UpdateApplicationDecisionResponse>(
    `/company/applications/${encodeURIComponent(applicationId)}/status`,
    { status },
    { auth: "required", signal },
  );
}

export function getCompanyApplicationHistory(
  applicationId: string,
  signal: AbortSignal,
): Promise<CompanyApplicationHistoryResponse> {
  return apiClient.get<CompanyApplicationHistoryResponse>(
    `/company/applications/${encodeURIComponent(applicationId)}/history`,
    { auth: "required", signal },
  );
}

export function downloadCompanyApplicationCv(
  applicationId: string,
  signal: AbortSignal,
): Promise<File> {
  return apiClient.getPrivateCv(
    `/company/applications/${encodeURIComponent(applicationId)}/cv`,
    signal,
  );
}

export function downloadCompanyHistoricalDocument(
  applicationId: string,
  documentId: string,
  signal: AbortSignal,
): Promise<File> {
  return apiClient.getPrivateCv(
    `/company/applications/${encodeURIComponent(applicationId)}/documents/${encodeURIComponent(documentId)}`,
    signal,
  );
}
