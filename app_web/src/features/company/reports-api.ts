import { apiClient } from "@/lib/api";
import type { ApplicationStatus, JobStatus } from "@/types/company";

export interface CompanyReportJobRow {
  id: string;
  title: string;
  status: JobStatus;
  createdAt: string;
  applicationsByStatus: Partial<Record<ApplicationStatus, number>>;
}

export interface CompanyReportsData {
  generatedAt: string;
  summary: {
    jobsByStatus: Partial<Record<JobStatus, number>>;
    applicationsByStatus: Partial<Record<ApplicationStatus, number>>;
  };
  jobs: CompanyReportJobRow[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export function getCompanyReports(
  page: number,
  signal: AbortSignal,
): Promise<CompanyReportsData> {
  return apiClient.get<CompanyReportsData>(`/company/reports?page=${encodeURIComponent(String(page))}`, {
    auth: "required",
    signal,
  });
}

export function exportCompanyReportXlsx(signal: AbortSignal): Promise<Blob> {
  return apiClient.getPrivateXlsx("/company/reports/export", signal);
}
