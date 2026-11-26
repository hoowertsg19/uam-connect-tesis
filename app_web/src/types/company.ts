import type React from "react";

import type {
  ApplicationStatus,
  ApprovalStatus,
  JobModality,
  JobStatus,
  OpportunityType,
} from "@/types/api";

export type {
  ApplicationStatus,
  ApprovalStatus,
  JobModality,
  JobStatus,
  OpportunityType,
};

export type CompanyNavKey =
  | "home"
  | "dashboard"
  | "vacancies"
  | "applicants"
  | "notifications"
  | "profile"
  | "reports"
  | "settings"
  | "help";

export interface CompanyLayoutProps {
  children: React.ReactNode;
  activeItem: CompanyNavKey;
  section: string;
}

export interface CompanyNotificationSummary {
  unreadCount: number | undefined;
  refresh: () => Promise<void>;
}

export interface CompanySessionSnapshot {
  readonly sessionEpoch: number;
  readonly userId: string;
  readonly role: "COMPANY";
  readonly token: string;
}

export interface CompanyDashboardCandidate {
  applicationId: string;
  status: ApplicationStatus;
  appliedAt: string;
  jobId: string | null;
  jobTitle: string;
  userId: string | null;
  fullName: string;
  major: string;
  profilePictureUrl: string | null;
}

export interface CompanyDashboardStats {
  activeJobs: number;
  draftJobs: number;
  pausedJobs: number;
  newCandidates: number;
  reviewing: number;
}

export interface CompanyDashboardData {
  companyName: string;
  employmentEnabled?: boolean;
  logoUrl: string | null;
  stats: CompanyDashboardStats;
  recentCandidates: CompanyDashboardCandidate[];
  candidatesPagination: {
    page: number;
    total: number;
    totalPages: number;
    limit: number;
  };
}

export interface CompanyCommunityMetrics {
  followers: number;
  publishedVacancies: number;
  activeVacancies: number;
}

export interface CompanyProfileDetail {
  id: string;
  companyName: string;
  contactName: string;
  nif: string;
  sector: string;
  phone: string;
  recruiterAcademicLevel?: string | null;
  recruiterJobTitle?: string | null;
  corporatePhone?: string | null;
  phoneExtension?: string | null;
  location: string;
  officeAddress: string;
  description: string | null;
  website: string | null;
  revision: number;
  approvalStatus: ApprovalStatus;
  profilePictureUrl: string | null;
  email: string;
  memberSince: string | null;
  metrics: CompanyCommunityMetrics;
}

export interface CompanyProfileUpdatePayload {
  website?: string | null;
  phone?: string;
  recruiterAcademicLevel?: string;
  recruiterJobTitle?: string;
  corporatePhone?: string;
  phoneExtension?: string | null;
  sector?: string;
  description?: string | null;
  location?: string;
  officeAddress?: string;
}

export interface CompanyGalleryPhoto {
  id: string;
  url: string;
  caption: string;
  createdAt: string;
}

export interface CompanyGalleryData {
  photos: CompanyGalleryPhoto[];
  limit: number;
}

export interface CompanyNotificationPreferences {
  newApplicants: boolean;
  jobApproval: boolean;
}
