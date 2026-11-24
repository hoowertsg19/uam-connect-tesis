import type { JobModality, JobStatus, OpportunityType } from "@/types/company";

export interface VacancyFormState {
  title: string;
  description: string;
  requirements: string;
  sector: string;
  opportunityType: OpportunityType;
  targetCareers: string[];
  location: string;
  modality: JobModality;
  offersSalary: boolean;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryRange: string | null;
  slotsAvailable: number;
  applicationLimit: number;
  schedule: string;
  contactDetails: string;
  benefitsConditions: string;
  applicationDeadline: string; // YYYY-MM-DD o vacío
}

export interface VacancyApplicationStats {
  total: number;
  active: number;
  pending: number;
  reviewing: number;
  accepted: number;
  rejected: number;
  withdrawn: number;
}

export interface VacancyCapacitySnapshot {
  slotsAvailable: number;
  applicationLimit: number;
  acceptedApplications: number;
  availableSlots: number;
  remainingApplicationSlots: number;
  capacityStatus: "ACCEPTING" | "FILLED" | "APPLICATION_LIMIT_REACHED" | "DEADLINE_EXPIRED";
  isAcceptingApplications: boolean;
}

export interface VacancyItem extends VacancyFormState {
  id: string;
  status: JobStatus;
  reactivationReviewRequired?: boolean;
  currentVersionId: string | null;
  versionNumber: number;
  publishedAt: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  versionsCount: number;
  applicationStats: VacancyApplicationStats;
  capacity: VacancyCapacitySnapshot;
}

export interface VacancyQualityReviewResult {
  isReadyForSubmission: boolean;
  missingFields: string[];
  contradictions: string[];
  observations: string[];
  disclaimer: string;
}

export const UAM_CAREER_OPTIONS = [
  "Ingeniería en Sistemas de Información",
  "Ingeniería Industrial",
  "Ingeniería Civil",
  "Administración de Empresas",
  "Contabilidad y Finanzas",
  "Economía Empresarial",
  "Marketing y Publicidad",
  "Negocios Internacionales",
  "Derecho",
  "Comunicación y Relaciones Públicas",
  "Arquitectura",
  "Diseño Gráfico",
  "Psicología",
  "Medicina",
  "Odontología",
] as const;

export function createEmptyVacancyForm(): VacancyFormState {
  return {
    title: "",
    description: "",
    requirements: "",
    sector: "",
    opportunityType: "VACANCY",
    targetCareers: [],
    location: "",
    modality: "ON_SITE",
    offersSalary: false,
    salaryMin: null,
    salaryMax: null,
    salaryRange: null,
    slotsAvailable: 1,
    applicationLimit: 25,
    schedule: "",
    contactDetails: "",
    benefitsConditions: "",
    applicationDeadline: "",
  };
}
