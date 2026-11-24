import { request, type CompanyProfile, type Job } from "./apiClient";
export type Paging = {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};
export type Decision = {
  decision: string;
  reason: string | null;
  createdAt: string;
  actor: string;
};
export type Change = {
  field: string;
  label: string;
  before: string;
  after: string;
};
export type CompanyDetail = CompanyProfile & {
  decisions: Decision[];
  jobs: {
    id: string;
    title: string;
    status: string;
    publishedAt: string | null;
  }[];
};
export type JobDetail = Job & {
  assistantAvailability?: { available: boolean; code: string | null; message: string };
  decisions: Decision[];
  events: {
    eventType: string;
    fromStatus: string | null;
    toStatus: string | null;
    createdAt: string;
  }[];
  changes: Change[];
  hasPrevious: boolean;
  waitingHours: number;
  submittedAt: string;
};
export function canConsultAssistant(job: Pick<JobDetail, "assistantAvailability">): boolean {
  return job.assistantAvailability?.available === true;
}
export type ManagedRow = (CompanyProfile | Job) & {
  submittedAt: string;
  waitingHours: number;
};
export type ManagementList = {
  rows: ManagedRow[];
  pagination: Paging;
  counts: Record<string, number>;
};
export type AssistantMode = "analyze" | "observations" | "compare";
export type AssistantResult = {
  summary: string;
  findings: {
    field: string;
    label: string;
    quote: string;
    observation: string;
  }[];
  draft: string;
  provider: string;
  changes: Change[];
  notice: string;
  generatedAt: string;
};
export type Operations = {
  checkedAt: string;
  mail: {
    configured: boolean;
    mode: string;
    lastSentAt: string | null;
    counts: Record<string, number>;
  };
  worker: {
    state: string;
    checkedAt: string | null;
    components: Record<string, string> | null;
  };
  ai: { enabled: boolean; provider: string };
};
export type QueueItem = {
  title: string;
  kind: string;
  since: string;
  href: string;
  waitingHours: number;
};
export function getManagementList(
  kind: "companies" | "jobs",
  params: Record<string, string | number>,
) {
  return request<ManagementList>(
    `/admin/workspace/${kind}?${new URLSearchParams(Object.entries(params).map(([key, value]) => [key, String(value)]))}`,
  );
}
export const getCompanyDetail = (id: string) =>
  request<CompanyDetail>(
    `/admin/workspace/companies/${encodeURIComponent(id)}`,
  );
export const getJobDetail = (id: string) =>
  request<JobDetail>(`/admin/workspace/jobs/${encodeURIComponent(id)}`);
export const getOperations = () =>
  request<Operations>("/admin/workspace/operations");
export const getAttentionQueue = () =>
  request<QueueItem[]>("/admin/workspace/queue");
export const consultReviewAssistant = (
  id: string,
  mode: AssistantMode,
  reviewRequestEventId?: string | null,
) =>
  request<AssistantResult>(
    `/admin/workspace/jobs/${encodeURIComponent(id)}/assistant`,
    {
      method: "POST",
      body: JSON.stringify({
        mode,
        reviewRequestEventId: reviewRequestEventId ?? null,
      }),
    },
  );
export const getParticipantDetail = (id: string) =>
  request<{
    id: string;
    email: string;
    role: string;
    approvalStatus: string;
    emailVerifiedAt: string | null;
    studentProfile: {
      firstName: string;
      lastName: string;
      cif: string;
      major: string;
    } | null;
  }>(`/admin/workspace/participants/${encodeURIComponent(id)}`);
export function waitingLabel(hours: number) {
  return hours < 1
    ? "Menos de una hora"
    : hours < 24
      ? `${hours} h en espera`
      : `${Math.floor(hours / 24)} ${Math.floor(hours / 24) === 1 ? "día" : "días"} en espera`;
}
