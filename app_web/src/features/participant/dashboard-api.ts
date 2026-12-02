import { apiClient } from "@/lib/api";
import type { JobModality, OpportunityType, StudentProfileSummary } from "@/types/api";

export interface ParticipantProfile extends StudentProfileSummary {
  preferredTracks?: string[];
  preferredModalities?: string[];
  cvUrl: string | null;
  hasCv?: boolean;
  skills: string[];
  languages: Array<{ language: string; level: string }>;
  experienceProjects: Array<{ id: string }>;
}

export interface DashboardJob {
  id: string;
  title: string;
  description: string;
  requirements: string | null;
  location: string | null;
  modality: JobModality;
  opportunityType: OpportunityType;
  schedule: string | null;
  saved?: boolean;
  hasApplied?: boolean;
  capacity?: { isAcceptingApplications: boolean };
  matchedSkills?: string[];
  matchReasons?: string[];
  companyProfile: { id?: string; companyName: string; location: string | null } | null;
}

export interface SavedDashboardJob {
  id: string;
  createdAt?: string;
  job: DashboardJob | null;
}

interface RecommendationSummary {
  jobs: DashboardJob[];
  counts: { recommended: number; saved: number };
}

interface ExploreJobs {
  jobs: DashboardJob[];
  pagination: { total: number };
}

export function getParticipantProfile(signal: AbortSignal) {
  return apiClient.get<ParticipantProfile>("/profile/student", { auth: "required", signal });
}

export function getRecommendations(signal: AbortSignal) {
  return apiClient.get<RecommendationSummary>("/participants/jobs/recommended?limit=3", { auth: "required", signal });
}

export function getSavedJobs(signal: AbortSignal) {
  return apiClient.get<SavedDashboardJob[]>("/participants/jobs/saved", { auth: "required", signal });
}

export function getExploreJobs(signal: AbortSignal, type: OpportunityType | "") {
  const params = new URLSearchParams({ limit: "3" });
  if (type) params.set("opportunityType", type);
  return apiClient.get<ExploreJobs>(`/participants/jobs?${params}`, { auth: "required", signal });
}

export function toggleSavedJob(id: string, signal: AbortSignal) {
  return apiClient.post<{ saved: boolean }>(`/participants/jobs/${encodeURIComponent(id)}/save`, undefined, { auth: "required", signal });
}

export function updateProfilePreferences(
  preferences: { preferredCity: string; availability: string; preferredTracks?: string[]; preferredModalities?: string[] },
  signal: AbortSignal,
) {
  return apiClient.patch<ParticipantProfile>("/profile/student", preferences, { auth: "required", signal });
}
