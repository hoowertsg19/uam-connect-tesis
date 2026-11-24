export type InternshipStatus = "ACCEPTED_PENDING_START" | "ACTIVE" | "COMPLETED" | "CANCELLED";
export type InternshipKind = "CURRICULAR" | "NON_CURRICULAR";

export const internshipLabels: Record<InternshipStatus, string> = {
  ACCEPTED_PENDING_START: "Aceptada · pendiente de inicio",
  ACTIVE: "Activa",
  COMPLETED: "Finalizada",
  CANCELLED: "Cancelada",
};

export interface InternshipCommitment {
  status: InternshipStatus | null;
  kind: InternshipKind | null;
  cancelRequested: boolean;
  reconciled: boolean;
}

export interface InternshipEnrollment {
  id: string;
  programName: string;
  completed: boolean;
}

export interface InternshipApplyOptions {
  eligible: boolean;
  kind: InternshipKind | null;
  enrollments?: InternshipEnrollment[];
  applicationId?: string;
  message?: string;
}

export interface InternshipCase {
  applicable: boolean;
  commitment: InternshipCommitment | null;
  eligible?: boolean;
  message?: string;
  historical?: boolean;
  selectionRequired?: boolean;
  enrollments?: InternshipEnrollment[];
}
