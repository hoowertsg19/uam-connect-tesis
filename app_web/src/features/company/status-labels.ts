import type { BadgeProps } from "@/components/ui/badge";
import type {
  ApplicationStatus,
  JobModality,
  JobStatus,
  OpportunityType,
} from "@/types/company";

type BadgeVariant = NonNullable<BadgeProps["variant"]>;

export const JOB_STATUS_META: Record<JobStatus, { label: string; variant: BadgeVariant }> = {
  DRAFT: { label: "Borrador", variant: "draft" },
  PENDING_APPROVAL: { label: "En revisión", variant: "pending" },
  OPEN: { label: "Activa", variant: "published" },
  PAUSED: { label: "Pausada", variant: "pending" },
  CLOSED: { label: "Cerrada", variant: "neutral" },
  ARCHIVED: { label: "Archivada", variant: "neutral" },
  REJECTED: { label: "Rechazada", variant: "rejected" },
};

export const APPLICATION_STATUS_META: Record<
  ApplicationStatus,
  { label: string; variant: BadgeVariant }
> = {
  PENDING: { label: "Recibida", variant: "brand" },
  REVIEWING: { label: "En revisión", variant: "pending" },
  ACCEPTED: { label: "Seleccionada", variant: "published" },
  REJECTED: { label: "No seleccionada", variant: "rejected" },
  WITHDRAWN: { label: "Retirada", variant: "neutral" },
};

export const MODALITY_LABELS: Record<JobModality, string> = {
  ON_SITE: "Presencial",
  HYBRID: "Híbrida",
  REMOTE: "Remota",
};

export const OPPORTUNITY_TYPE_LABELS: Record<OpportunityType, string> = {
  VACANCY: "Vacante",
  INTERNSHIP: "Pasantía",
};

export function formatCompanyDate(iso: string | null | undefined): string {
  if (!iso) return "Sin fecha";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "Sin fecha";
  return new Intl.DateTimeFormat("es-NI", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(parsed);
}

export function formatCompanyDateTime(iso: string | null | undefined): string {
  if (!iso) return "Sin fecha";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "Sin fecha";
  return new Intl.DateTimeFormat("es-NI", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(parsed);
}
