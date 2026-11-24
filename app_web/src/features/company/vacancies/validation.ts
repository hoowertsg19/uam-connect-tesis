import type { VacancyFormState, VacancyItem } from "./types";

export const RN10_MIN_SLOTS = 1;
export const RN10_MAX_SLOTS = 100;
export const RN10_MAX_APPLICATION_LIMIT = 500;
export const RN10_SALARY_MIN = 0;
export const RN10_SALARY_MAX = 50_000;
export const ARCHIVE_REASON_MIN_LENGTH = 5;

export type VacancyValidationErrors = Partial<Record<keyof VacancyFormState | "general", string>>;

function hasOfferCondition(value: string): boolean {
  const text = value.trim();
  return text.length > 0 && !/^(no especificad[oa]|no definid[oa])$/i.test(text);
}

/**
 * Validación estricta RN-10 / Tabla 7 alineada con `backend_api/src/services/vacancyService.js`.
 */
export function validateVacancyForSubmission(
  form: VacancyFormState,
  now: Date = new Date(),
): VacancyValidationErrors {
  const errors: VacancyValidationErrors = {};

  if (!form.title.trim()) {
    errors.title = "Ingresa el título del puesto.";
  }
  if (!form.description.trim()) {
    errors.description = "Describe las funciones y alcance de la oportunidad.";
  }
  if (!form.requirements.trim()) {
    errors.requirements = "Indica los requisitos del perfil buscado.";
  }
  if (!Array.isArray(form.targetCareers) || form.targetCareers.filter((c) => c.trim()).length === 0) {
    errors.targetCareers = "Selecciona al menos una carrera o perfil académico objetivo.";
  }
  if (form.modality !== "REMOTE" && !form.location.trim()) {
    errors.location =
      "La ubicación física es obligatoria para modalidades presencial o híbrida.";
  }
  if (!hasOfferCondition(form.schedule)) {
    errors.schedule = "Indica el horario o dedicación estimada.";
  }
  if (!hasOfferCondition(form.contactDetails)) {
    errors.contactDetails = "Indica los datos de contacto de la oferta.";
  }
  if (!hasOfferCondition(form.benefitsConditions)) {
    errors.benefitsConditions = "Especifica los beneficios, estipendio o condiciones ofrecidas.";
  }

  const deadline = form.applicationDeadline.trim();
  if (deadline) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(deadline);
    if (!match) {
      errors.applicationDeadline = "Ingresa una fecha válida en formato AAAA-MM-DD.";
    } else {
      const year = Number(match[1]);
      const month = Number(match[2]);
      const day = Number(match[3]);
      const parsedDate = new Date(year, month - 1, day);
      const todayIso = [
        now.getFullYear(),
        String(now.getMonth() + 1).padStart(2, "0"),
        String(now.getDate()).padStart(2, "0"),
      ].join("-");
      if (
        Number.isNaN(parsedDate.getTime()) ||
        parsedDate.getFullYear() !== year ||
        parsedDate.getMonth() + 1 !== month ||
        parsedDate.getDate() !== day
      ) {
        errors.applicationDeadline = "Ingresa una fecha válida en formato AAAA-MM-DD.";
      } else if (deadline <= todayIso) {
        errors.applicationDeadline = "La fecha límite debe ser posterior a la fecha actual.";
      }
    }
  }

  Object.assign(errors, validateVacancyCapacity(form));

  if (form.offersSalary) {
    const { salaryMin, salaryMax } = form;
    if (
      salaryMin === null ||
      !Number.isFinite(salaryMin) ||
      salaryMin < RN10_SALARY_MIN ||
      salaryMin > RN10_SALARY_MAX ||
      salaryMax === null ||
      !Number.isFinite(salaryMax) ||
      salaryMax < RN10_SALARY_MIN ||
      salaryMax > RN10_SALARY_MAX
    ) {
      errors.salaryMin = `El rango salarial debe usar números finitos entre ${RN10_SALARY_MIN} y ${RN10_SALARY_MAX} USD.`;
    } else if (salaryMin > salaryMax) {
      errors.salaryMin = "El salario mínimo no puede ser mayor que el salario máximo.";
    }
  }

  return errors;
}

export function validateVacancyCapacity(form: VacancyFormState): VacancyValidationErrors {
  const errors: VacancyValidationErrors = {};
  if (
    !Number.isInteger(form.slotsAvailable) ||
    form.slotsAvailable < RN10_MIN_SLOTS ||
    form.slotsAvailable > RN10_MAX_SLOTS
  ) {
    errors.slotsAvailable = `Ingresa un número entero entre ${RN10_MIN_SLOTS} y ${RN10_MAX_SLOTS}.`;
  }
  if (
    !Number.isInteger(form.applicationLimit) ||
    form.applicationLimit < RN10_MIN_SLOTS ||
    form.applicationLimit > RN10_MAX_APPLICATION_LIMIT
  ) {
    errors.applicationLimit = `Ingresa un número entero entre ${RN10_MIN_SLOTS} y ${RN10_MAX_APPLICATION_LIMIT}.`;
  } else if (!errors.slotsAvailable && form.applicationLimit < form.slotsAvailable) {
    errors.applicationLimit = "El límite de postulaciones debe cubrir todos los cupos.";
  }
  return errors;
}

export function validateArchiveReason(reason: string): string | null {
  if (reason.trim().length < ARCHIVE_REASON_MIN_LENGTH) {
    return `Indica un motivo de al menos ${ARCHIVE_REASON_MIN_LENGTH} caracteres para archivar.`;
  }
  return null;
}

/**
 * Regla RN-12: solo pueden eliminarse físicamente borradores sin versión publicada,
 * sin versiones previas ni postulaciones registradas.
 */
export function isDraftDeletable(job: VacancyItem): boolean {
  return (
    job.status === "DRAFT" &&
    !job.currentVersionId &&
    job.versionsCount === 0 &&
    job.applicationStats.total === 0
  );
}

export function isJobEditable(status: VacancyItem["status"]): boolean {
  return status === "DRAFT" || status === "REJECTED" || status === "PAUSED";
}
