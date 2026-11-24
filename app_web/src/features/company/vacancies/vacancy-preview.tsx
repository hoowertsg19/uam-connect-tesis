import { Calendar, Clock, DollarSign, Eye, MapPin, Users } from "lucide-react";

import { Badge } from "@/components/ui/badge";

import {
  formatCompanyDate,
  MODALITY_LABELS,
  OPPORTUNITY_TYPE_LABELS,
} from "../status-labels";
import type { VacancyFormState } from "./types";

interface VacancyPreviewProps {
  form: VacancyFormState;
  companyName?: string;
}

/**
 * Vista previa fiel S10.5 alimentada por el mismo `VacancyFormState` del formulario.
 */
export function VacancyPreview({ form, companyName }: VacancyPreviewProps) {
  const salaryLabel = form.offersSalary
    ? form.salaryRange?.trim() ||
      (form.salaryMin !== null && form.salaryMax !== null
        ? `USD ${form.salaryMin} - ${form.salaryMax}`
        : "Remuneración por definir")
    : "Sin rango salarial publicado";

  return (
    <article
      aria-label="Vista previa de vacante para participantes"
      className="company-panel grid gap-4 border-primary/25 bg-[#FBFDFE]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCE9EB] pb-3">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary uppercase">
          <Eye className="size-4" aria-hidden="true" />
          Vista previa del participante (S10.5)
        </span>
        <Badge variant="brand">{OPPORTUNITY_TYPE_LABELS[form.opportunityType]}</Badge>
      </div>

      <div className="grid gap-1">
        <h2 className="text-xl font-bold text-[#073F4B]">
          {form.title.trim() || "Título de la oportunidad"}
        </h2>
        <p className="text-sm text-uam-muted">
          {companyName || "Tu empresa"} {form.sector.trim() ? `· ${form.sector.trim()}` : ""}
        </p>
      </div>

      <div className="flex flex-wrap gap-2 text-xs text-[#142E38]">
        <span className="inline-flex items-center gap-1 rounded-lg bg-[#E7F6F6] px-2.5 py-1 font-medium text-[#073F4B]">
          <MapPin className="size-3.5 text-primary" aria-hidden="true" />
          {MODALITY_LABELS[form.modality]} ·{" "}
          {form.location.trim() || (form.modality === "REMOTE" ? "Remoto" : "Ubicación pendiente")}
        </span>
        <span className="inline-flex items-center gap-1 rounded-lg bg-[#F4F7F8] px-2.5 py-1">
          <Clock className="size-3.5 text-primary" aria-hidden="true" />
          {form.schedule.trim() || "Horario pendiente"}
        </span>
        <span className="inline-flex items-center gap-1 rounded-lg bg-[#F4F7F8] px-2.5 py-1">
          <Users className="size-3.5 text-primary" aria-hidden="true" />
          {form.slotsAvailable} cupo(s) · máx. {form.applicationLimit} postulaciones
        </span>
        <span className="inline-flex items-center gap-1 rounded-lg bg-[#F4F7F8] px-2.5 py-1">
          <DollarSign className="size-3.5 text-primary" aria-hidden="true" />
          {salaryLabel}
        </span>
        {form.applicationDeadline && (
          <span className="inline-flex items-center gap-1 rounded-lg bg-[#F4F7F8] px-2.5 py-1">
            <Calendar className="size-3.5 text-primary" aria-hidden="true" />
            Cierre: {formatCompanyDate(form.applicationDeadline)}
          </span>
        )}
      </div>

      <section className="grid gap-1">
        <h3 className="text-sm font-semibold text-[#073F4B]">Descripción</h3>
        <p className="whitespace-pre-line text-sm text-[#142E38]">
          {form.description.trim() || "La descripción de funciones aparecerá aquí."}
        </p>
      </section>

      <section className="grid gap-1">
        <h3 className="text-sm font-semibold text-[#073F4B]">Requisitos</h3>
        <p className="whitespace-pre-line text-sm text-[#142E38]">
          {form.requirements.trim() || "Los requisitos del perfil aparecerán aquí."}
        </p>
      </section>

      <section className="grid gap-1.5">
        <h3 className="text-sm font-semibold text-[#073F4B]">Carreras objetivo</h3>
        {form.targetCareers.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {form.targetCareers.map((career) => (
              <Badge key={career} variant="neutral">
                {career}
              </Badge>
            ))}
          </div>
        ) : (
          <p className="text-xs text-uam-muted">Ninguna carrera seleccionada aún.</p>
        )}
      </section>

      <section className="grid gap-1">
        <h3 className="text-sm font-semibold text-[#073F4B]">Beneficios y condiciones</h3>
        <p className="whitespace-pre-line text-sm text-[#142E38]">
          {form.benefitsConditions.trim() || "Aún sin beneficios o estipendio definido."}
        </p>
      </section>

      <section className="grid gap-1 border-t border-[#DCE9EB] pt-3">
        <h3 className="text-sm font-semibold text-[#073F4B]">Contacto de la oferta</h3>
        <p className="text-sm text-[#142E38]">
          {form.contactDetails.trim() || "Aún sin datos de contacto."}
        </p>
      </section>
    </article>
  );
}
