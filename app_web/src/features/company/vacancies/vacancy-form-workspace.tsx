"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  Lock,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  Users,
} from "lucide-react";

import { CompanyLayout } from "@/components/layout/company-layout";
import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SectorCatalogStatus, useCompanySectors } from "@/features/company/sector-catalog";
import { normalizeApiError } from "@/lib/api";
import type { JobModality, OpportunityType } from "@/types/company";

import { getCompanyProfile } from "../company-api";
import { useCompanySessionGuard } from "../session-guard";
import { JOB_STATUS_META, MODALITY_LABELS, OPPORTUNITY_TYPE_LABELS } from "../status-labels";
import {
  createCompanyJob,
  discardCompanyJobRevision,
  listCompanyJobs,
  publishDraftCompanyJob,
  reviewVacancyQuality,
  reviseCompanyJob,
  saveDraftCompanyJob,
} from "./api";
import {
  createEmptyVacancyForm,
  UAM_CAREER_OPTIONS,
  type VacancyFormState,
  type VacancyItem,
  type VacancyQualityReviewResult,
} from "./types";
import { VacancyPreview } from "./vacancy-preview";
import {
  isJobEditable,
  validateVacancyCapacity,
  validateVacancyForSubmission,
  type VacancyValidationErrors,
} from "./validation";

const WIZARD_TITLES = ["Define la oportunidad", "Describe el perfil que buscas", "Revisa antes de publicar", "Así verán tu oportunidad"];
const GENERAL_FIELDS = new Set(["title", "location"]);

function getStepErrors(errors: VacancyValidationErrors, step: 1 | 2): VacancyValidationErrors {
  return Object.fromEntries(
    Object.entries(errors).filter(([field]) => GENERAL_FIELDS.has(field) === (step === 1)),
  );
}

interface VacancyFormWorkspaceProps {
  jobId?: string;
  previewOnly?: boolean;
}

function itemToForm(item: VacancyItem): VacancyFormState {
  return {
    title: item.title,
    description: item.description,
    requirements: item.requirements,
    sector: item.sector,
    opportunityType: item.opportunityType,
    targetCareers: [...item.targetCareers],
    location: item.location,
    modality: item.modality,
    offersSalary: item.offersSalary,
    salaryMin: item.salaryMin,
    salaryMax: item.salaryMax,
    salaryRange: item.salaryRange,
    slotsAvailable: item.slotsAvailable,
    applicationLimit: item.applicationLimit,
    schedule: item.schedule,
    contactDetails: item.contactDetails,
    benefitsConditions: item.benefitsConditions,
    applicationDeadline: item.applicationDeadline,
  };
}

export function VacancyFormWorkspace({ jobId, previewOnly = false }: VacancyFormWorkspaceProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const guard = useCompanySessionGuard();
  const isEditMode = Boolean(jobId);

  const [existingJob, setExistingJob] = useState<VacancyItem | null>(null);
  const [form, setForm] = useState<VacancyFormState>(createEmptyVacancyForm);
  const [loading, setLoading] = useState(isEditMode);
  const catalog = useCompanySectors("vacancy");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  const [step, setStep] = useState<1 | 2 | 3 | 4>(() => {
    if (!jobId || searchParams.get("saved") !== "draft") return 1;
    const savedStep = searchParams.get("step");
    return savedStep === "2" ? 2 : savedStep === "3" ? 3 : savedStep === "4" ? 4 : 1;
  });
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const feedbackRef = useRef<HTMLDivElement>(null);

  const goToStep = (next: 1 | 2 | 3 | 4) => {
    setStep(next);
    requestAnimationFrame(() => stepHeading.current?.focus());
  };
  const [validationErrors, setValidationErrors] = useState<VacancyValidationErrors>({});
  const [inFlight, setInFlight] = useState<
    null | "draft" | "submit" | "quality" | "revise" | "discard"
  >(null);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const savedParam = searchParams.get("saved");
  const visibleFeedback =
    feedback ??
    (savedParam === "draft"
      ? {
          kind: "ok" as const,
          text: "Borrador guardado correctamente. Puedes retomarlo en cualquier momento.",
        }
      : savedParam === "submitted"
        ? {
            kind: "ok" as const,
            text: "Oportunidad enviada a revisión institucional. Quedará bloqueada hasta la decisión del coordinador.",
          }
        : null);
  const [qualityReview, setQualityReview] = useState<VacancyQualityReviewResult | null>(null);
  const [qualityError, setQualityError] = useState<string | null>(null);
  const [customCareer, setCustomCareer] = useState("");

  const loadExistingJob = useCallback(
    async (signal: AbortSignal, preserveForm = false) => {
      if (!jobId) return;
      const snapshot = guard.capture();
      if (!snapshot) return;
      if (!preserveForm) setLoading(true);
      setLoadError(null);
      setNotFound(false);
      try {
        const list = await listCompanyJobs("", signal);
        if (!guard.isActive(snapshot) || signal.aborted) return;
        const found = list.find((item) => item.id === jobId);
        if (!found) {
          setNotFound(true);
          setExistingJob(null);
          return;
        }
        setExistingJob(found);
        if (!preserveForm) {
          const loadedForm = itemToForm(found);
          setForm(loadedForm);
          if (isJobEditable(found.status)) {
            const errors = validateVacancyForSubmission(loadedForm);
            const generalInvalid = Object.keys(getStepErrors(errors, 1)).length > 0;
            const requirementsInvalid = Object.keys(getStepErrors(errors, 2)).length > 0;
            setStep((previous) => {
              if (previous > 1 && generalInvalid) return 1;
              if (previous > 2 && requirementsInvalid) return 2;
              return previous;
            });
          }
        }
      } catch (cause) {
        if (!guard.isActive(snapshot) || signal.aborted) return;
        const normalized = normalizeApiError(cause);
        if (!normalized.isAborted) setLoadError(normalized.message);
      } finally {
        if (guard.isActive(snapshot) && !signal.aborted) setLoading(false);
      }
    },
    [guard, jobId],
  );

  useEffect(() => {
    if (!jobId) return;
    const controller = new AbortController();
    const task = Promise.resolve().then(() => {
      if (!controller.signal.aborted) void loadExistingJob(controller.signal, false);
    });
    void task;
    return () => controller.abort();
  }, [jobId, loadExistingJob]);

  const editable = !previewOnly && (!existingJob || isJobEditable(existingJob.status));
  const lockedInReview = existingJob?.status === "PENDING_APPROVAL";
  const currentStep = editable ? step : 4;
  const [companyName, setCompanyName] = useState<string>();

  useEffect(() => {
    if (currentStep !== 4 || companyName) return;
    const snapshot = guard.capture();
    if (!snapshot) return;
    const controller = new AbortController();
    void getCompanyProfile(controller.signal).then(
      (profile) => {
        if (!controller.signal.aborted && guard.isActive(snapshot)) setCompanyName(profile.companyName);
      },
      () => {
        // El nombre complementa los datos del formulario y se vuelve a consultar al abrir la vista previa.
      },
    );
    return () => controller.abort();
  }, [companyName, currentStep, guard]);

  const updateField = <K extends keyof VacancyFormState>(key: K, value: VacancyFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (feedback?.kind === "err") setFeedback(null);
    setValidationErrors((prev) => {
      if (!prev[key]) return prev;
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
  };

  const toggleCareer = (career: string) => {
    const exists = form.targetCareers.includes(career);
    updateField(
      "targetCareers",
      exists
        ? form.targetCareers.filter((item) => item !== career)
        : [...form.targetCareers, career],
    );
  };

  const handleAddCustomCareer = () => {
    const trimmed = customCareer.trim();
    if (!trimmed) return;
    if (!form.targetCareers.includes(trimmed)) {
      updateField("targetCareers", [...form.targetCareers, trimmed]);
    }
    setCustomCareer("");
  };

  const handleSaveDraft = async () => {
    if (inFlight || !editable) return;
    const errors = validateVacancyCapacity(form);
    if (errors.slotsAvailable || errors.applicationLimit) {
      setValidationErrors(errors);
      setStep(2);
      setFeedback({ kind: "err", text: "Revisa la capacidad indicada antes de guardar el borrador." });
      const fieldId = errors.slotsAvailable ? "vacancy-slots" : "vacancy-limit";
      requestAnimationFrame(() => document.getElementById(fieldId)?.focus());
      return;
    }
    const request = guard.beginRequest();
    if (!request) return;
    const { snapshot, signal, finish } = request;
    setInFlight("draft");
    setFeedback(null);
    try {
      const saved = await saveDraftCompanyJob(form, existingJob?.id, signal);
      if (!guard.isActive(snapshot)) return;
      setExistingJob(saved);
      setFeedback({
        kind: "ok",
        text: "Borrador guardado correctamente. Puedes retomarlo en cualquier momento.",
      });
      if (!jobId && saved.id) {
        router.replace(`/company-vacancies/${encodeURIComponent(saved.id)}?saved=draft&step=${step}`);
      }
    } catch (cause) {
      if (!guard.isActive(snapshot)) return;
      const normalized = normalizeApiError(cause);
      setFeedback({ kind: "err", text: normalized.message });
      if (normalized.status === 409 && jobId) {
        // Conserva VacancyFormState mientras sincroniza estado real
        await loadExistingJob(signal, true);
      }
    } finally {
      finish();
      if (guard.isActive(snapshot)) setInFlight(null);
    }
  };

  const handleStepSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editable || inFlight) return;
    setFeedback(null);
    if (step === 4) return;
    const allErrors = validateVacancyForSubmission(form);
    const errors = step === 3 ? allErrors : getStepErrors(allErrors, step);
    setValidationErrors(errors);
    if (Object.keys(errors).length > 0) {
      if (step === 3) setStep(Object.keys(getStepErrors(errors, 1)).length ? 1 : 2);
      setFeedback({ kind: "err", text: "Revisa los campos marcados para continuar." });
      requestAnimationFrame(() => feedbackRef.current?.focus());
      return;
    }
    goToStep(step === 1 ? 2 : step === 2 ? 3 : 4);
  };

  const handleSubmitForReview = async () => {
    if (inFlight || !editable) return;
    setFeedback(null);

    const errors = validateVacancyForSubmission(form);
    setValidationErrors(errors);
    if (Object.keys(errors).length > 0) {
      setStep(Object.keys(getStepErrors(errors, 1)).length > 0 ? 1 : 2);
      setFeedback({
        kind: "err",
        text: "Revisa los campos obligatorios marcados antes de enviar a revisión institucional.",
      });
      requestAnimationFrame(() => feedbackRef.current?.focus());
      return;
    }

    const request = guard.beginRequest();
    if (!request) return;
    const { snapshot, signal, finish } = request;
    setInFlight("submit");
    try {
      const submitted = existingJob?.id
        ? await publishDraftCompanyJob(existingJob.id, form, signal)
        : await createCompanyJob(form, signal);
      if (!guard.isActive(snapshot)) return;
      setExistingJob(submitted);
      setFeedback({
        kind: "ok",
        text: "Oportunidad enviada a revisión institucional. Quedará bloqueada hasta la decisión del coordinador.",
      });
      if (!jobId && submitted.id) {
        router.replace(`/company-vacancies/${encodeURIComponent(submitted.id)}?saved=submitted`);
      }
    } catch (cause) {
      if (!guard.isActive(snapshot)) return;
      const normalized = normalizeApiError(cause);
      setFeedback({ kind: "err", text: normalized.message });
      if (normalized.status === 409 && jobId) {
        await loadExistingJob(signal, true);
      }
    } finally {
      finish();
      if (guard.isActive(snapshot)) setInFlight(null);
    }
  };

  const handleQualityReview = async () => {
    if (inFlight) return;
    const request = guard.beginRequest();
    if (!request) return;
    const { snapshot, signal, finish } = request;
    setInFlight("quality");
    setQualityError(null);
    try {
      const res = await reviewVacancyQuality(form, signal);
      if (!guard.isActive(snapshot)) return;
      setQualityReview(res);
    } catch (cause) {
      if (!guard.isActive(snapshot)) return;
      setQualityError(
        `${normalizeApiError(cause).message} Puedes continuar editando o enviar tu vacante normalmente.`,
      );
    } finally {
      finish();
      if (guard.isActive(snapshot)) setInFlight(null);
    }
  };

  const handleStartRevision = async () => {
    if (!existingJob || inFlight) return;
    const request = guard.beginRequest();
    if (!request) return;
    const { snapshot, signal, finish } = request;
    setInFlight("revise");
    setFeedback(null);
    try {
      const updated = await reviseCompanyJob(
        existingJob.id,
        "Revisión material iniciada desde editor de vacante.",
        signal,
      );
      if (!guard.isActive(snapshot)) return;
      setExistingJob(updated);
      goToStep(1);
      setFeedback({
        kind: "ok",
        text: "Oportunidad pausada para revisión material. Realiza tus cambios y envíala a revisión.",
      });
    } catch (cause) {
      if (!guard.isActive(snapshot)) return;
      setFeedback({ kind: "err", text: normalizeApiError(cause).message });
    } finally {
      finish();
      if (guard.isActive(snapshot)) setInFlight(null);
    }
  };

  const handleDiscardRevision = async () => {
    if (!existingJob || inFlight) return;
    const request = guard.beginRequest();
    if (!request) return;
    const { snapshot, signal, finish } = request;
    setInFlight("discard");
    setFeedback(null);
    try {
      const restored = await discardCompanyJobRevision(existingJob.id, signal);
      if (!guard.isActive(snapshot)) return;
      setExistingJob(restored);
      setForm(itemToForm(restored));
      setFeedback({
        kind: "ok",
        text: "Cambios descartados. Se restauró la última versión publicada aprobada.",
      });
    } catch (cause) {
      if (!guard.isActive(snapshot)) return;
      setFeedback({ kind: "err", text: normalizeApiError(cause).message });
    } finally {
      finish();
      if (guard.isActive(snapshot)) setInFlight(null);
    }
  };

  return (
    <CompanyLayout
      activeItem="vacancies"
      section={isEditMode ? "Detalle de vacante" : "Nueva vacante"}
    >
      <div className="company-workspace">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/company-vacancies">
              <ArrowLeft className="size-4" aria-hidden="true" />
              Volver a vacantes
            </Link>
          </Button>
          <div className="flex flex-wrap gap-2">
            {previewOnly && existingJob && (
              <Button asChild variant="outline" size="sm">
                <Link href={`/company-vacancies/${encodeURIComponent(existingJob.id)}`}>Ir a la gestión de la vacante</Link>
              </Button>
            )}
            {existingJob && (
              <Button asChild variant="outline" size="sm">
                <Link
                  href={`/company-vacancies/${encodeURIComponent(existingJob.id)}/applicants`}
                >
                  <Users className="size-4" aria-hidden="true" />
                  Candidatos ({existingJob.applicationStats.total})
                </Link>
              </Button>
            )}
          </div>
        </div>

        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="grid gap-1">
            <h1 ref={stepHeading} tabIndex={-1} className="text-2xl font-bold text-[#073F4B] sm:text-3xl">
              {WIZARD_TITLES[currentStep - 1]}
            </h1>
            <p className="text-sm text-uam-muted">
              {currentStep === 4
                ? "Vista previa para participantes"
                : "Completa los requisitos institucionales (RN-10) o guarda un borrador para continuar después."}
            </p>          </div>
          {existingJob && (
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={JOB_STATUS_META[existingJob.status].variant}>
                {JOB_STATUS_META[existingJob.status].label}
              </Badge>
              {existingJob.versionNumber > 0 && (
                <Badge variant="neutral">Versión v{existingJob.versionNumber}</Badge>
              )}
            </div>
          )}
        </header>

        {loading ? (
          <LoadingState title="Cargando vacante..." />
        ) : notFound ? (
          <ErrorState
            title="Oportunidad no encontrada"
            description="Esta vacante no existe o no pertenece a tu empresa."
            retryLabel="Ir a mis vacantes"
            onRetry={() => router.push("/company-vacancies")}
          />
        ) : loadError ? (
          <ErrorState
            title="No pudimos cargar la vacante"
            description={loadError}
            onRetry={() => {
              const controller = new AbortController();
              void loadExistingJob(controller.signal, false);
            }}
          />
        ) : (
          <>
            {lockedInReview && (
              <div
                role="status"
                className="flex flex-wrap items-center gap-2 rounded-xl border border-[#8A5400]/25 bg-[#FFF4DB] p-4 text-sm text-[#8A5400]"
              >
                <Lock className="size-4 shrink-0" aria-hidden="true" />
                <span>
                  Esta oportunidad está en revisión institucional (PENDING_APPROVAL). La edición y
                  las mutaciones permanecen bloqueadas hasta que el coordinador emita una decisión.
                </span>
              </div>
            )}

            {!previewOnly && existingJob?.status === "OPEN" && existingJob.currentVersionId && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/25 bg-[#E7F6F6] p-4 text-sm text-[#073F4B]">
                <span>
                  Esta oportunidad está publicada (OPEN). Para editar campos materiales, inicia una
                  revisión material (pausará temporalmente la vacante).
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  loading={inFlight === "revise"}
                  disabled={Boolean(inFlight)}
                  onClick={() => void handleStartRevision()}
                >
                  Iniciar revisión material
                </Button>
              </div>
            )}

            {!previewOnly && existingJob?.status === "PAUSED" && existingJob.currentVersionId && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#8A5400]/25 bg-[#FFF9EC] p-4 text-sm text-[#142E38]">
                <span>
                  Oportunidad pausada con versión publicada v{existingJob.versionNumber}. Puedes
                  guardar cambios, reenviar a revisión o descartar y restaurar la versión aprobada.
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  loading={inFlight === "discard"}
                  disabled={Boolean(inFlight)}
                  onClick={() => void handleDiscardRevision()}
                >
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  Descartar cambios
                </Button>
              </div>
            )}

            {!previewOnly && visibleFeedback && (
              <div
                ref={feedbackRef}
                tabIndex={-1}
                role={visibleFeedback.kind === "err" ? "alert" : "status"}
                aria-live="polite"
                className={
                  visibleFeedback.kind === "err"
                    ? "rounded-xl border border-destructive/30 bg-[#FDEEEE] px-4 py-3 text-sm text-destructive"
                    : "rounded-xl border border-uam-success/30 bg-[#E9F5EE] px-4 py-3 text-sm text-uam-success"
                }
              >
                {visibleFeedback.text}
              </div>
            )}

            <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              {currentStep === 4 ? (
                <VacancyPreview form={form} companyName={companyName} />
              ) : (
                <form onSubmit={handleStepSubmit} noValidate className="company-panel grid min-w-0 gap-5 [&_div]:min-w-0 [&_input]:min-w-0 [&_select]:min-w-0 [&_textarea]:min-w-0">
                  <ol className="grid min-w-0 gap-2 text-sm sm:grid-cols-3" aria-label="Pasos de la vacante">
                    {(["Información", "Requisitos", "Revisión"] as const).map((label, index) => {
                      const destination = (index + 1) as 1 | 2 | 3;
                      return (
                        <li key={label} aria-current={currentStep === destination ? "step" : undefined}>
                          <Button type="button" variant={currentStep === destination ? "secondary" : "ghost"}
                            size="sm" disabled={destination >= currentStep || Boolean(inFlight)}
                            className="w-full justify-start disabled:opacity-100"
                            onClick={() => goToStep(destination)}>
                            {destination}. {label}
                          </Button>
                        </li>
                      );
                    })}
                  </ol>
                  <fieldset disabled={Boolean(inFlight)} className="grid min-w-0 gap-4">
                    <legend className="sr-only">{WIZARD_TITLES[currentStep - 1]}</legend>
                    {currentStep === 1 && (
                      <>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div className="grid gap-1.5 sm:col-span-2">
                            <Label htmlFor="vacancy-title">Título del puesto *</Label>
                            <Input
                              id="vacancy-title"
                              placeholder="Ej. Desarrollador Frontend Junior"
                              value={form.title}
                              onChange={(e) => updateField("title", e.target.value)}
                              aria-invalid={Boolean(validationErrors.title)}
                              aria-describedby={validationErrors.title ? "vacancy-title-error" : undefined}
                            />
                            {validationErrors.title && (
                              <p id="vacancy-title-error" className="text-xs text-destructive">
                                {validationErrors.title}
                              </p>
                            )}
                          </div>

                          <div className="grid gap-1.5">
                            <Label htmlFor="vacancy-type">Tipo de oportunidad *</Label>
                            <select
                              id="vacancy-type"
                              className="company-select"
                              value={form.opportunityType}
                              onChange={(e) =>
                                updateField("opportunityType", e.target.value as OpportunityType)
                              }
                            >
                              <option value="VACANCY">Vacante laboral</option>
                              <option value="INTERNSHIP">Pasantía</option>
                            </select>
                          </div>

                          <div className="grid gap-1.5">
                            <Label htmlFor="vacancy-sector">Sector</Label>
                            <select
                              id="vacancy-sector"
                              className="company-select"
                              value={form.sector}
                              disabled={!catalog.ready}
                              onChange={(e) => updateField("sector", e.target.value)}
                            >
                              <option value="">Selecciona un sector</option>
                              {catalog.options(form.sector).map((s) => (
                                <option key={s} value={s}>
                                  {s}
                                </option>
                              ))}
                            </select>
                            <SectorCatalogStatus catalog={catalog} />
                          </div>
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div className="grid gap-1.5">
                            <Label htmlFor="vacancy-modality">Modalidad *</Label>
                            <select
                              id="vacancy-modality"
                              className="company-select"
                              value={form.modality}
                              onChange={(e) => updateField("modality", e.target.value as JobModality)}
                            >
                              <option value="ON_SITE">Presencial</option>
                              <option value="HYBRID">Híbrida</option>
                              <option value="REMOTE">Remota</option>
                            </select>
                          </div>

                          <div className="grid gap-1.5">
                            <Label htmlFor="vacancy-location">
                              Ubicación {form.modality === "REMOTE" ? "(opcional en remoto)" : "*"}
                            </Label>
                            <Input
                              id="vacancy-location"
                              placeholder={
                                form.modality === "REMOTE" ? "Remoto" : "Ej. Managua, Nicaragua"
                              }
                              value={form.location}
                              onChange={(e) => updateField("location", e.target.value)}
                              aria-invalid={Boolean(validationErrors.location)}
                              aria-describedby={validationErrors.location ? "vacancy-location-error" : undefined}
                            />
                            {validationErrors.location && (
                              <p id="vacancy-location-error" className="text-xs text-destructive">
                                {validationErrors.location}
                              </p>
                            )}
                          </div>
                        </div>
                      </>
                    )}
                    {currentStep === 2 && (
                      <>
                        <div className="grid gap-1.5">
                          <Label htmlFor="vacancy-description">Descripción de funciones y alcance *</Label>
                          <textarea
                            id="vacancy-description"
                            rows={4}
                            className="min-w-0 company-textarea"
                            placeholder="Detalla responsabilidades, equipo y objetivos del puesto..."
                            value={form.description}
                            onChange={(e) => updateField("description", e.target.value)}
                            aria-invalid={Boolean(validationErrors.description)}
                              aria-describedby={validationErrors.description ? "vacancy-description-error" : undefined}
                          />
                          {validationErrors.description && (
                            <p id="vacancy-description-error" className="text-xs text-destructive">
                              {validationErrors.description}
                            </p>
                          )}
                        </div>

                        <div className="grid gap-1.5">
                          <Label htmlFor="vacancy-requirements">Requisitos del perfil *</Label>
                          <textarea
                            id="vacancy-requirements"
                            rows={3}
                            className="min-w-0 company-textarea"
                            placeholder="Competencias técnicas, herramientas, idiomas o nivel académico..."
                            value={form.requirements}
                            onChange={(e) => updateField("requirements", e.target.value)}
                            aria-invalid={Boolean(validationErrors.requirements)}
                              aria-describedby={validationErrors.requirements ? "vacancy-requirements-error" : undefined}
                          />
                          {validationErrors.requirements && (
                            <p id="vacancy-requirements-error" className="text-xs text-destructive">
                              {validationErrors.requirements}
                            </p>
                          )}
                        </div>

                        <div className="grid gap-2" role="group" aria-labelledby="vacancy-careers-label"
                          aria-describedby={validationErrors.targetCareers ? "vacancy-targetCareers-error" : undefined}>
                          <span id="vacancy-careers-label" className="text-sm font-medium text-[#142E38]">
                            Carreras objetivo (mínimo 1) *
                          </span>
                          <div className="flex flex-wrap gap-2">
                            {[...new Set([...UAM_CAREER_OPTIONS, ...form.targetCareers])].map((career) => {
                              const selected = form.targetCareers.includes(career);
                              return (
                                <Button
                                  key={career}
                                  type="button"
                                  size="sm"
                                  variant={selected ? "primary" : "outline"}
                                  aria-pressed={selected}
                                  onClick={() => toggleCareer(career)}
                                >
                                  {career}
                                </Button>
                              );
                            })}
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <Input
                              aria-label="Agregar carrera personalizada"
                              placeholder="Agregar otra carrera o especialidad..."
                              value={customCareer}
                              onChange={(e) => setCustomCareer(e.target.value)}
                              className="min-w-0 max-w-xs"
                            />
                            <Button type="button" variant="secondary" size="sm" onClick={handleAddCustomCareer}>
                              Agregar carrera
                            </Button>
                          </div>
                          {validationErrors.targetCareers && (
                            <p id="vacancy-targetCareers-error" className="text-xs text-destructive">
                              {validationErrors.targetCareers}
                            </p>
                          )}
                        </div>

                        <div className="grid gap-4 sm:grid-cols-2">
                          <div className="grid gap-1.5">
                            <Label htmlFor="vacancy-schedule">Horario o dedicación *</Label>
                            <Input
                              id="vacancy-schedule"
                              placeholder="Ej. Lunes a viernes, 8:00 a.m. - 5:00 p.m."
                              value={form.schedule}
                              onChange={(e) => updateField("schedule", e.target.value)}
                              aria-invalid={Boolean(validationErrors.schedule)}
                              aria-describedby={validationErrors.schedule ? "vacancy-schedule-error" : undefined}
                            />
                            {validationErrors.schedule && (
                              <p id="vacancy-schedule-error" className="text-xs text-destructive">
                                {validationErrors.schedule}
                              </p>
                            )}
                          </div>

                          <div className="grid gap-1.5">
                            <Label htmlFor="vacancy-deadline">Fecha límite de postulación</Label>
                            <Input
                              id="vacancy-deadline"
                              type="date"
                              value={form.applicationDeadline}
                              onChange={(e) => updateField("applicationDeadline", e.target.value)}
                              aria-invalid={Boolean(validationErrors.applicationDeadline)}
                              aria-describedby={validationErrors.applicationDeadline ? "vacancy-applicationDeadline-error" : undefined}
                            />
                            {validationErrors.applicationDeadline && (
                              <p id="vacancy-applicationDeadline-error" className="text-xs text-destructive">
                                {validationErrors.applicationDeadline}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="grid gap-4 sm:grid-cols-2">
                          <div className="grid gap-1.5">
                            <Label htmlFor="vacancy-contact">Datos de contacto de la oferta *</Label>
                            <Input
                              id="vacancy-contact"
                              placeholder="Ej. talento@empresa.com · Tel. 2222-0000"
                              value={form.contactDetails}
                              onChange={(e) => updateField("contactDetails", e.target.value)}
                              aria-invalid={Boolean(validationErrors.contactDetails)}
                              aria-describedby={validationErrors.contactDetails ? "vacancy-contactDetails-error" : undefined}
                            />
                            {validationErrors.contactDetails && (
                              <p id="vacancy-contactDetails-error" className="text-xs text-destructive">
                                {validationErrors.contactDetails}
                              </p>
                            )}
                          </div>

                          <div className="grid gap-1.5">
                            <Label htmlFor="vacancy-benefits">Beneficios / estipendio *</Label>
                            <Input
                              id="vacancy-benefits"
                              placeholder="Ej. Seguro médico, capacitación continua y bonos"
                              value={form.benefitsConditions}
                              onChange={(e) => updateField("benefitsConditions", e.target.value)}
                              aria-invalid={Boolean(validationErrors.benefitsConditions)}
                              aria-describedby={validationErrors.benefitsConditions ? "vacancy-benefitsConditions-error" : undefined}
                            />
                            {validationErrors.benefitsConditions && (
                              <p id="vacancy-benefitsConditions-error" className="text-xs text-destructive">
                                {validationErrors.benefitsConditions}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="grid gap-4 sm:grid-cols-2">
                          <div className="grid gap-1.5">
                            <Label htmlFor="vacancy-slots">Cupos disponibles (1–100) *</Label>
                            <Input
                              id="vacancy-slots"
                              type="number"
                              min={1}
                              max={100}
                              value={form.slotsAvailable}
                              onChange={(e) =>
                                updateField("slotsAvailable", Number(e.target.value))
                              }
                              aria-invalid={Boolean(validationErrors.slotsAvailable)}
                              aria-describedby={validationErrors.slotsAvailable ? "vacancy-slotsAvailable-error" : undefined}
                            />
                            {validationErrors.slotsAvailable && (
                              <p id="vacancy-slotsAvailable-error" className="text-xs text-destructive">
                                {validationErrors.slotsAvailable}
                              </p>
                            )}
                          </div>

                          <div className="grid gap-1.5">
                            <Label htmlFor="vacancy-limit">Límite de postulaciones (máx. 500) *</Label>
                            <Input
                              id="vacancy-limit"
                              type="number"
                              min={Math.max(1, form.slotsAvailable)}
                              max={500}
                              value={form.applicationLimit}
                              onChange={(e) =>
                                updateField("applicationLimit", Number(e.target.value))
                              }
                              aria-invalid={Boolean(validationErrors.applicationLimit)}
                              aria-describedby={validationErrors.applicationLimit ? "vacancy-applicationLimit-error" : undefined}
                            />
                            {validationErrors.applicationLimit && (
                              <p id="vacancy-applicationLimit-error" className="text-xs text-destructive">
                                {validationErrors.applicationLimit}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="grid gap-3 rounded-xl border border-[#DCE9EB] bg-[#F8FBFB] p-4">
                          <label className="flex min-h-10 items-center gap-3 text-sm font-medium text-[#142E38]">
                            <input
                              type="checkbox"
                              checked={form.offersSalary}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                setForm((prev) => ({
                                  ...prev,
                                  offersSalary: checked,
                                  salaryMin: checked ? prev.salaryMin : null,
                                  salaryMax: checked ? prev.salaryMax : null,
                                  salaryRange: checked ? prev.salaryRange : null,
                                }));
                              }}
                              className="size-4 accent-primary"
                            />
                            <span>Publicar rango salarial en USD</span>
                          </label>

                          {form.offersSalary && (
                            <div className="grid gap-3 sm:grid-cols-2">
                              <div className="grid gap-1.5">
                                <Label htmlFor="vacancy-salary-min">Salario mínimo (USD)</Label>
                                <Input
                                  id="vacancy-salary-min"
                                  aria-invalid={Boolean(validationErrors.salaryMin)}
                                  aria-describedby={validationErrors.salaryMin ? "vacancy-salaryMin-error" : undefined}
                                  type="number"
                                  min={0}
                                  max={50000}
                                  value={form.salaryMin ?? ""}
                                  onChange={(e) =>
                                    updateField(
                                      "salaryMin",
                                      e.target.value === "" ? null : Number(e.target.value),
                                    )
                                  }
                                />
                              </div>
                              <div className="grid gap-1.5">
                                <Label htmlFor="vacancy-salary-max">Salario máximo (USD)</Label>
                                <Input
                                  id="vacancy-salary-max"
                                  aria-invalid={Boolean(validationErrors.salaryMin)}
                                  aria-describedby={validationErrors.salaryMin ? "vacancy-salaryMin-error" : undefined}
                                  type="number"
                                  min={0}
                                  max={50000}
                                  value={form.salaryMax ?? ""}
                                  onChange={(e) =>
                                    updateField(
                                      "salaryMax",
                                      e.target.value === "" ? null : Number(e.target.value),
                                    )
                                  }
                                />
                              </div>
                              {validationErrors.salaryMin && (
                                <p id="vacancy-salaryMin-error" className="text-xs text-destructive sm:col-span-2">
                                  {validationErrors.salaryMin}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      </>
                    )}
                    {currentStep === 3 && (
                      <dl className="grid gap-4 text-sm [&_dt]:font-medium [&_dt]:text-uam-muted [&_dd]:whitespace-pre-line [&_dd]:[overflow-wrap:anywhere]">
                        <div><dt>Oportunidad</dt><dd>{form.title}</dd></div>
                        <div><dt>Ubicación y modalidad</dt><dd>{form.location ? form.location + " · " : ""}{MODALITY_LABELS[form.modality]}</dd></div>
                        <div><dt>Tipo</dt><dd>{OPPORTUNITY_TYPE_LABELS[form.opportunityType]}</dd></div>
                        <div><dt>Descripción</dt><dd>{form.description}</dd></div>
                        <div><dt>Requisitos</dt><dd>{form.requirements}</dd></div>
                      </dl>
                    )}
                  </fieldset>
                  <div className="flex flex-wrap gap-2 border-t border-[#DCE9EB] pt-4">
                    <Button type="submit" disabled={Boolean(inFlight)}>
                      {currentStep === 3 && <Eye className="size-4" aria-hidden="true" />}
                      {currentStep === 3 ? "Ver vista previa" : "Continuar"}
                    </Button>
                    {currentStep === 1 ? (
                      <Button asChild variant="outline"><Link href="/company-vacancies">Cancelar</Link></Button>
                    ) : (
                      <Button type="button" variant="outline" disabled={Boolean(inFlight)}
                        onClick={() => goToStep(currentStep === 3 ? 2 : 1)}>Atrás</Button>
                    )}
                  </div>
                  {currentStep === 3 && (
                    <>
                      <Button type="button" variant="outline" className="justify-self-start"
                        loading={inFlight === "quality"} disabled={Boolean(inFlight)}
                        onClick={() => void handleQualityReview()}>
                        <Sparkles className="size-4" aria-hidden="true" />
                        Revisar calidad del anuncio
                      </Button>
                        {qualityError && (
                          <p role="status" aria-live="polite" className="text-xs text-uam-muted">
                            {qualityError}
                          </p>
                        )}

                        {qualityReview && (
                          <section
                            aria-label="Resultado del revisor de calidad"
                            className="grid gap-2 rounded-xl border border-[#DCE9EB] bg-[#F8FBFB] p-4 text-xs"
                          >
                            <div className="flex items-center gap-2 font-semibold text-[#073F4B]">
                              {qualityReview.isReadyForSubmission ? (
                                <CheckCircle2 className="size-4 text-uam-success" aria-hidden="true" />
                              ) : (
                                <AlertTriangle className="size-4 text-[#8A5400]" aria-hidden="true" />
                              )}
                              <span>
                                {qualityReview.isReadyForSubmission
                                  ? "Anuncio listo para enviar a revisión institucional."
                                  : "Se detectaron puntos por revisar antes del envío."}
                              </span>
                            </div>
                            {qualityReview.missingFields.length > 0 && (
                              <div>
                                <strong className="text-destructive">Campos faltantes:</strong>
                                <ul className="list-disc pl-5 text-[#142E38]">
                                  {qualityReview.missingFields.map((item) => (
                                    <li key={item}>{item}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                            {qualityReview.contradictions.length > 0 && (
                              <div>
                                <strong className="text-destructive">Inconsistencias detectadas:</strong>
                                <ul className="list-disc pl-5 text-[#142E38]">
                                  {qualityReview.contradictions.map((item) => (
                                    <li key={item}>{item}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                            {qualityReview.observations.length > 0 && (
                              <div>
                                <strong className="text-[#073F4B]">Sugerencias:</strong>
                                <ul className="list-disc pl-5 text-uam-muted">
                                  {qualityReview.observations.map((item) => (
                                    <li key={item}>{item}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                            {qualityReview.disclaimer && (
                              <p className="text-[11px] text-uam-muted">{qualityReview.disclaimer}</p>
                            )}
                          </section>
                        )}
                    </>
                  )}
                </form>
              )}
              {editable && (
                <aside className={currentStep === 4 ? "company-panel grid min-w-0 gap-3" :
                  "company-panel grid min-w-0 gap-3 bg-[#E7F6F6]!"}>
                  <h2 className="font-bold text-[#073F4B]">
                    {currentStep === 4 ? "Revisa antes de publicar" : "Tu trabajo se conserva al guardar"}
                  </h2>
                  <p className="text-sm text-uam-muted">
                    {currentStep === 4
                      ? "Confirma el envío para que el equipo institucional revise la oportunidad antes de publicarla."
                      : "Guarda un borrador para retomar la oportunidad más tarde."}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {currentStep === 4 && (
                      <>
                        <Button type="button" loading={inFlight === "submit"} disabled={Boolean(inFlight)}
                          onClick={() => void handleSubmitForReview()}>
                          <Send className="size-4" aria-hidden="true" />
                          Enviar a revisión
                        </Button>
                        <Button type="button" variant="outline" disabled={Boolean(inFlight)}
                          onClick={() => goToStep(3)}>Volver a editar</Button>
                      </>
                    )}
                    <Button type="button" variant={currentStep === 4 ? "outline" : "secondary"}
                      loading={inFlight === "draft"} disabled={Boolean(inFlight)} onClick={() => void handleSaveDraft()}>
                      <Save className="size-4" aria-hidden="true" />
                      Guardar borrador
                    </Button>
                  </div>
                </aside>
              )}
            </div>
          </>
        )}
      </div>
    </CompanyLayout>
  );
}
