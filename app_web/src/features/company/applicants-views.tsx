"use client";

import { cvFormatLabel } from "@/lib/cv-file";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileText,
  History,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  Users,
  XCircle,
} from "lucide-react";

import { CompanyContentLoading, CompanyPageHeader } from "@/components/layout/company-workspace";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { normalizeApiError } from "@/lib/api";
import type { ApplicationStatus, CompanyDashboardData } from "@/types/company";

import {
  getAllowedCompanyTransitions,
  getCompanyApplicationHistory,
  getCompanyJobApplications,
  downloadCompanyApplicationCv,
  downloadCompanyHistoricalDocument,
  updateCompanyApplicationStatus,
  type CompanyApplicationHistoryResponse,
  type CompanyDecisionStatus,
  type CompanyJobApplicationItem,
  type CompanyJobApplicationsResponse,
} from "./applicants-api";
import { CandidateComparison } from "./candidate-comparison";
import { AuthorizedGrades } from "./authorized-grades";
import { DeclaredAvailability } from "./declared-availability";
import { InternshipProgress } from "../participant/internship";
import type { InternshipCase } from "../participant/internship-types";
import { getCompanyInternship, requestInternshipCancellation } from "./applicants-api";
import { candidateDisplayName, formatLanguages, MAX_COMPARED_CANDIDATES } from "./candidate-profile";
import { getCompanyDashboard, type DashboardCandidateFilter } from "./company-api";
import { useCompanySessionGuard } from "./session-guard";
import {
  APPLICATION_STATUS_META,
  formatCompanyDate,
  formatCompanyDateTime,
  JOB_STATUS_META,
} from "./status-labels";

const NON_CONTRACTUAL_DISCLAIMER =
  "Una selección en UAM Connect no confirma ni formaliza una contratación laboral.";

const GLOBAL_FILTERS: Array<{ value: DashboardCandidateFilter; label: string }> = [
  { value: "", label: "Todos" },
  { value: "PENDING", label: "Recibidas" },
  { value: "REVIEWING", label: "En revisión" },
  { value: "ACCEPTED", label: "Seleccionadas" },
  { value: "REJECTED", label: "No seleccionadas" },
];

const JOB_APP_FILTERS: Array<{ value: ApplicationStatus | ""; label: string }> = [
  { value: "", label: "Todas" },
  { value: "PENDING", label: "Recibidas" },
  { value: "REVIEWING", label: "En revisión" },
  { value: "ACCEPTED", label: "Seleccionadas" },
  { value: "REJECTED", label: "No seleccionadas" },
  { value: "WITHDRAWN", label: "Retiradas" },
];

function parseDashboardFilter(raw: string | null): DashboardCandidateFilter {
  const upper = (raw ?? "").trim().toUpperCase();
  if (upper === "PENDING" || upper === "REVIEWING" || upper === "ACCEPTED" || upper === "REJECTED") {
    return upper;
  }
  return "";
}

/**
 * Vista global `/company-applicants`:
 * Usa `GET /company/dashboard` paginado/filtrado como fuente primaria (decisión C4 de Astra),
 * evitando fan-out descontrolado sobre N vacantes.
 */
export function CompanyApplicantsGlobalView() {
  const searchParams = useSearchParams();
  const guard = useCompanySessionGuard();

  const [statusFilter, setStatusFilter] = useState<DashboardCandidateFilter>(() =>
    parseDashboardFilter(searchParams.get("status")),
  );
  const [page, setPage] = useState(1);
  const [data, setData] = useState<CompanyDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const loadCandidates = useCallback(
    async (signal: AbortSignal) => {
      const snapshot = guard.capture();
      if (!snapshot) return;
      setLoading(true);
      setError(null);
      try {
        const res = await getCompanyDashboard(
          { candidatesPage: page, candidateStatus: statusFilter },
          signal,
        );
        if (!guard.isActive(snapshot) || signal.aborted) return;
        setData(res);
      } catch (cause) {
        if (!guard.isActive(snapshot) || signal.aborted) return;
        const normalized = normalizeApiError(cause);
        if (!normalized.isAborted) setError(normalized.message);
      } finally {
        if (guard.isActive(snapshot) && !signal.aborted) setLoading(false);
      }
    },
    [guard, page, statusFilter],
  );

  useEffect(() => {
    const controller = new AbortController();
    const task = Promise.resolve().then(() => {
      if (!controller.signal.aborted) void loadCandidates(controller.signal);
    });
    void task;
    return () => controller.abort();
  }, [loadCandidates, reloadTick]);

  return (
      <div className="company-workspace">
        <CompanyPageHeader section="applicants" title="Postulaciones recibidas"
          description="Filtra las postulaciones por estado y abre el expediente de cada candidato para evaluarlo."
          actions={<Button
            type="button"
            variant="outline"
            onClick={() => setReloadTick((tick) => tick + 1)}
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Actualizar
          </Button>}
        />

        <section className="company-panel company-list-panel" aria-label="Listado de postulaciones">
          <div className="company-list-tools">
            <h2 className="company-section-title">Bandeja de candidatos</h2>
            {data && !loading && <p className="company-list-count" role="status">
              <strong>{data.candidatesPagination.total}</strong> {data.candidatesPagination.total === 1 ? "postulación" : "postulaciones"}
            </p>}
          </div>
          <div className="company-list-toolbar">
          <div className="company-filters" role="group" aria-label="Filtrar candidatos por estado">
            {GLOBAL_FILTERS.map((filter) => {
              const active = statusFilter === filter.value;
              return (
                <Button
                  key={filter.label}
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-pressed={active}
                  onClick={() => {
                    setStatusFilter(filter.value);
                    setPage(1);
                  }}
                >
                  {filter.label}
                </Button>
              );
            })}
          </div>
          </div>

          {loading && !data ? (
            <CompanyContentLoading title="Cargando postulaciones…" />
          ) : error && !data ? (
            <ErrorState
              title="No pudimos cargar los candidatos"
              description={error}
              onRetry={() => setReloadTick((tick) => tick + 1)}
            />
          ) : data && data.recentCandidates.length === 0 ? (
            <EmptyState
              className="company-empty"
              icon={<Users size={22} aria-hidden="true" />}
              title={statusFilter ? "No hay postulaciones en este estado" : "Aún no has recibido postulaciones"}
              description={statusFilter
                ? "Cambia el filtro para ver postulaciones en otros estados."
                : "Cuando alguien se postule a una vacante de tu empresa, podrás consultar y evaluar su expediente aquí."}
              action={
                <Button asChild variant="secondary" size="sm">
                  <Link href="/company-vacancies">Ver mis vacantes</Link>
                </Button>
              }
            />
          ) : data ? (
            <>
              <ul className="company-list" aria-busy={loading}>
                {data.recentCandidates.map((candidate) => {
                  const statusMeta = APPLICATION_STATUS_META[candidate.status];
                  const detailHref = candidate.jobId
                    ? `/company-vacancies/${encodeURIComponent(candidate.jobId)}/applicants/${encodeURIComponent(candidate.applicationId)}`
                    : null;
                  const jobAppsHref = candidate.jobId
                    ? `/company-vacancies/${encodeURIComponent(candidate.jobId)}/applicants`
                    : null;
                  return (
                    <li
                      key={candidate.applicationId}
                      className="company-record company-record--row"
                    >
                      <div className="company-record-identity">
                        <span className="company-record-icon" aria-hidden="true">
                          {candidate.fullName.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join("")}
                        </span>
                        <div className="grid min-w-0 gap-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <strong className="text-sm font-semibold text-[#142E38]">
                            {candidate.fullName}
                          </strong>
                          <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                        </div>
                        <p className="text-xs text-uam-muted">
                          {candidate.major} · Vacante: {candidate.jobTitle}
                        </p>
                        <p className="text-xs text-uam-muted">Recibida el <time dateTime={candidate.appliedAt}>{formatCompanyDate(candidate.appliedAt)}</time></p>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {jobAppsHref && (
                          <Button asChild variant="outline" size="sm">
                            <Link href={jobAppsHref}>Ver postulantes de la vacante</Link>
                          </Button>
                        )}
                        {detailHref && (
                          <Button asChild variant="secondary" size="sm">
                            <Link href={detailHref}>Evaluar candidato</Link>
                          </Button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>

              {data.candidatesPagination.totalPages > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DCE9EB] pt-3">
                  <p className="text-xs text-uam-muted">
                    Página {data.candidatesPagination.page} de {data.candidatesPagination.totalPages}{" "}
                    ({data.candidatesPagination.total} total)
                  </p>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={page <= 1 || loading}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      Anterior
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={page >= data.candidatesPagination.totalPages || loading}
                      onClick={() =>
                        setPage((p) => Math.min(data.candidatesPagination.totalPages, p + 1))
                      }
                    >
                      Siguiente
                    </Button>
                  </div>
                </div>
              )}
            </>
          ) : null}
        </section>
      </div>
  );
}

/**
 * Listado por vacante `/company-vacancies/[jobId]/applicants`
 */
export function CompanyJobApplicantsView({ jobId, initialIds, comparisonRoute = false }: {
  jobId: string;
  initialIds?: string[];
  comparisonRoute?: boolean;
}) {
  const router = useRouter();
  const guard = useCompanySessionGuard();
  const [data, setData] = useState<CompanyJobApplicationsResponse | null>(null);
  const [statusFilter, setStatusFilter] = useState<ApplicationStatus | "">("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [selectedIds, setSelectedIds] = useState(initialIds ?? []);
  const [unavailableSelection, setUnavailableSelection] = useState(false);
  const compareButton = useRef<HTMLButtonElement>(null);
  const selectionHeading = useRef<HTMLHeadingElement>(null);
  const restoreSelectionFocus = useRef(!comparisonRoute && Boolean(initialIds?.length));

  const loadJobApplicants = useCallback(
    async (signal: AbortSignal) => {
      const snapshot = guard.capture();
      if (!snapshot) return;
      setLoading(true);
      setError(null);
      try {
        const res = await getCompanyJobApplications(jobId, signal);
        if (!guard.isActive(snapshot) || signal.aborted) return;
        if (res.job.id !== jobId) {
          setData(null);
          setSelectedIds([]);
          setError("No pudimos verificar que las postulaciones pertenezcan a esta vacante.");
          return;
        }
        const applications = res.applications.filter((item) => item.jobId === jobId);
        setData({ ...res, applications });
        const authorized = new Set(applications.map((item) => item.id));
        setUnavailableSelection(initialIds?.some((id) => !authorized.has(id)) ?? false);
        setSelectedIds((previous) => previous.filter((id) => authorized.has(id)));
      } catch (cause) {
        if (!guard.isActive(snapshot) || signal.aborted) return;
        const normalized = normalizeApiError(cause);
        if (!normalized.isAborted) {
          if (normalized.status === 401 || normalized.status === 403 || normalized.status === 404) {
            setData(null);
            setSelectedIds([]);
          }
          setError(normalized.message);
        }
      } finally {
        if (guard.isActive(snapshot) && !signal.aborted) setLoading(false);
      }
    },
    [guard, jobId, initialIds],
  );

  useEffect(() => {
    const controller = new AbortController();
    const task = Promise.resolve().then(() => {
      if (!controller.signal.aborted) void loadJobApplicants(controller.signal);
    });
    void task;
    return () => controller.abort();
  }, [loadJobApplicants, reloadTick]);

  const byId = new Map(data?.applications.map((item) => [item.id, item]));
  const candidates = selectedIds.flatMap((id) => byId.get(id) ?? []);
  const vacancyPath = `/company-vacancies/${encodeURIComponent(jobId)}`;
  const openComparison = (ids: string[]) => {
    const query = new URLSearchParams({ ids: ids.join(",") });
    router.replace(`${vacancyPath}/compare?${query}`);
  };
  const backToSelection = (ids: string[]) => {
    const query = new URLSearchParams({ selected: ids.join(",") });
    router.replace(`${vacancyPath}/applicants?${query}`);
  };

  useEffect(() => {
    if (!data || !restoreSelectionFocus.current) return;
    restoreSelectionFocus.current = false;
    const target = candidates.length >= 2 ? compareButton.current : selectionHeading.current;
    target?.focus();
  }, [data, candidates.length]);

  const visibleApplications =
    data?.applications.filter((app) => !statusFilter || app.status === statusFilter) ?? [];

  return (
      <div className="company-workspace">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/company-vacancies">
              <ArrowLeft className="size-4" aria-hidden="true" />
              Volver a vacantes
            </Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setReloadTick((tick) => tick + 1)}
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Actualizar
          </Button>
        </div>

        {loading && !data ? (
          <CompanyContentLoading title="Cargando postulantes de la vacante…" />
        ) : error && !data ? (
          <ErrorState
            title="No pudimos cargar las postulaciones"
            description={error}
            onRetry={() => setReloadTick((tick) => tick + 1)}
          />
        ) : data ? (
          <>
            <CompanyPageHeader section="applicants" title={data.job.title}
              description={`${data.totalApplications} ${data.totalApplications === 1 ? "postulación registrada" : "postulaciones registradas"} · Versión ${data.job.versionNumber}`}
              actions={
                <Badge variant={JOB_STATUS_META[data.job.status].variant}>
                  {JOB_STATUS_META[data.job.status].label}
                </Badge>
              }
            />

            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            {unavailableSelection && <p role="status" className="text-sm text-uam-muted">Algunas postulaciones del enlace no están disponibles para esta vacante.</p>}
            {comparisonRoute && candidates.length >= 2 ? (
              <CandidateComparison jobId={jobId} candidates={candidates}
                onBack={() => backToSelection(candidates.map(({ id }) => id))}
                onRemove={(id) => {
                  const remaining = candidates.filter((item) => item.id !== id).map((item) => item.id);
                  if (remaining.length < 2) backToSelection(remaining);
                  else openComparison(remaining);
                }} />
            ) : (
              <section className="company-panel grid gap-4" aria-labelledby="candidate-selection-heading">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 ref={selectionHeading} tabIndex={-1} id="candidate-selection-heading"
                      className="text-base font-semibold text-[#073F4B]">Selecciona candidatos</h2>
                    <p role="status" className="text-xs text-uam-muted">
                      {candidates.length} de {MAX_COMPARED_CANDIDATES} seleccionados · Elige al menos dos para comparar.
                    </p>
                  </div>
                  <Button asChild size="sm">
                    <button ref={compareButton} type="button" disabled={candidates.length < 2}
                      onClick={() => openComparison(candidates.map(({ id }) => id))}>
                      Comparar candidatos
                    </button>
                  </Button>
                </div>
                <div className="company-filters" role="group" aria-label="Filtrar por estado">
                  {JOB_APP_FILTERS.map((filter) => {
                    const active = statusFilter === filter.value;
                    return (
                      <Button
                        key={filter.label}
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-pressed={active}
                        onClick={() => setStatusFilter(filter.value)}
                      >
                        {filter.label}
                      </Button>
                    );
                  })}
                </div>

                {visibleApplications.length === 0 ? (
                  <EmptyState
                    className="company-empty"
                    icon={<Users size={22} aria-hidden="true" />}
                    title="Sin postulaciones en este estado"
                    description="Todavía no hay candidatos que coincidan con el filtro seleccionado."
                  />
                ) : (
                  <ul className="company-list">
                    {visibleApplications.map((app) => {
                      const statusMeta = APPLICATION_STATUS_META[app.status];
                      const name = candidateDisplayName(app);
                      return (
                        <li
                          key={app.id}
                          className="company-record company-record--row"
                        >
                          <input
                            type="checkbox"
                            aria-label={`Comparar a ${name}`}
                            checked={selectedIds.includes(app.id)}
                            disabled={selectedIds.length >= MAX_COMPARED_CANDIDATES && !selectedIds.includes(app.id)}
                            className="size-5 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                            onChange={(event) => {
                              const checked = event.currentTarget.checked;
                              setSelectedIds((previous) => checked ? [...previous, app.id] : previous.filter((id) => id !== app.id));
                            }}
                          />
                          <div className="min-w-0 flex-1 grid gap-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <strong className="text-sm font-semibold text-[#142E38]">{name}</strong>
                              <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                              {app.jobVersion && (
                                <Badge variant="neutral">v{app.jobVersion.versionNumber}</Badge>
                              )}
                            </div>
                            <p className="text-xs text-uam-muted">
                              {app.user.studentProfile?.major || "Carrera no especificada"} ·{" "}
                              {app.user.email}
                            </p>
                            <p className="text-xs text-uam-muted">
                              Postulado el {formatCompanyDateTime(app.appliedAt)}
                            </p>
                          </div>

                          <Button asChild variant="secondary" size="sm">
                            <Link
                              href={`/company-vacancies/${encodeURIComponent(jobId)}/applicants/${encodeURIComponent(app.id)}`}
                            >
                              Ver perfil y evaluar
                            </Link>
                          </Button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            )}
          </>
        ) : null}
      </div>
  );
}

/**
 * Detalle de postulante y evaluación RN-05:
 * `/company-vacancies/[jobId]/applicants/[applicationId]`
 */
export function CompanyApplicantDetailView({
  jobId,
  applicationId,
  comparisonIds = [],
}: {
  jobId: string;
  applicationId: string;
  comparisonIds?: string[];
}) {
  const guard = useCompanySessionGuard();
  const [jobTitle, setJobTitle] = useState("");
  const [jobStatus, setJobStatus] = useState<CompanyJobApplicationsResponse["job"]["status"] | null>(
    null,
  );
  const [application, setApplication] = useState<CompanyJobApplicationItem | null>(null);
  const [history, setHistory] = useState<CompanyApplicationHistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mismatchOrNotFound, setMismatchOrNotFound] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  const [pendingDecision, setPendingDecision] = useState<CompanyDecisionStatus | null>(null);
  const [decisionBusy, setDecisionBusy] = useState(false);
  const [downloadBusyId, setDownloadBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [autoClosedNotice, setAutoClosedNotice] = useState(false);
  const [internship, setInternship] = useState<InternshipCase | null>(null);
  const [internshipReason, setInternshipReason] = useState("");
  const [cancellingInternship, setCancellingInternship] = useState(false);

  const loadDetail = useCallback(
    async (signal: AbortSignal) => {
      const snapshot = guard.capture();
      if (!snapshot) return;
      setLoading(true);
      setError(null);
      setMismatchOrNotFound(false);
      try {
        const [jobApps, appHistory] = await Promise.all([
          getCompanyJobApplications(jobId, signal),
          getCompanyApplicationHistory(applicationId, signal),
        ]);
        if (!guard.isActive(snapshot) || signal.aborted) return;

        // Integridad y PII: comprobar correspondencia empresa/vacante/postulación antes de renderizar PII.
        const matched = jobApps.applications.find(
          (item) => item.id === applicationId && item.jobId === jobId,
        );
        if (!matched) {
          setApplication(null);
          setHistory(null);
          setMismatchOrNotFound(true);
          return;
        }
        setJobTitle(jobApps.job.title);
        setJobStatus(jobApps.job.status);
        if (matched.internshipEnabled) {
          try {
            const state = await getCompanyInternship(matched.id, signal);
            if (!guard.isActive(snapshot) || signal.aborted) return;
            setInternship(state);
          } catch (cause) {
            if (!guard.isActive(snapshot) || signal.aborted) return;
            setInternship({ applicable: true, commitment: null, eligible: false, message: normalizeApiError(cause).message });
          }
        } else {
          setInternship(null);
        }
        setApplication(matched);
        setHistory(appHistory);
      } catch (cause) {
        if (!guard.isActive(snapshot) || signal.aborted) return;
        const normalized = normalizeApiError(cause);
        if (normalized.isAborted) return;
        if (normalized.status === 403 || normalized.status === 404) {
          setApplication(null);
          setHistory(null);
          setMismatchOrNotFound(true);
        } else {
          setError(normalized.message);
        }
      } finally {
        if (guard.isActive(snapshot) && !signal.aborted) setLoading(false);
      }
    },
    [applicationId, guard, jobId],
  );

  useEffect(() => {
    const controller = new AbortController();
    const task = Promise.resolve().then(() => {
      if (!controller.signal.aborted) void loadDetail(controller.signal);
    });
    void task;
    return () => controller.abort();
  }, [loadDetail, reloadTick]);

  async function submitInternshipCancellation() {
    if (!application || internshipReason.trim().length < 3 || cancellingInternship) return;
    const request = guard.beginRequest();
    if (!request) return;
    setCancellingInternship(true);
    setFeedback(null);
    try {
      await requestInternshipCancellation(application.id, internshipReason.trim(), request.signal);
      if (!guard.isActive(request.snapshot)) return;
      setInternshipReason("");
      setReloadTick((tick) => tick + 1);
    } catch (cause) {
      if (guard.isActive(request.snapshot)) setFeedback({ kind: "err", text: normalizeApiError(cause).message });
    } finally {
      request.finish();
      if (guard.isActive(request.snapshot)) setCancellingInternship(false);
    }
  }

  const handleConfirmDecision = async (nextStatus: CompanyDecisionStatus) => {
    if (!application || decisionBusy) return;
    if (nextStatus === "ACCEPTED" && application.internshipEnabled && internship?.eligible !== true) return;
    const request = guard.beginRequest();
    if (!request) return;
    const { snapshot, signal, finish } = request;
    setDecisionBusy(true);
    setFeedback(null);
    try {
      const result = await updateCompanyApplicationStatus(
        application.id,
        nextStatus,
        signal,
      );
      if (!guard.isActive(snapshot)) return;
      setPendingDecision(null);
      if (result.jobAutoClosed) {
        setAutoClosedNotice(true);
      }
      setFeedback({
        kind: "ok",
        text:
          nextStatus === "REVIEWING"
            ? "La postulación pasó a En revisión."
            : nextStatus === "ACCEPTED"
              ? "La persona candidata fue marcada como Seleccionada."
              : "La postulación concluyó como No seleccionada.",
      });
      setReloadTick((tick) => tick + 1);
    } catch (cause) {
      if (!guard.isActive(snapshot)) return;
      const normalized = normalizeApiError(cause);
      setPendingDecision(null);
      setFeedback({ kind: "err", text: normalized.message });
      if (normalized.status === 409) {
        setReloadTick((tick) => tick + 1);
      }
    } finally {
      finish();
      if (guard.isActive(snapshot)) setDecisionBusy(false);
    }
  };

  const handleDownloadCv = async (documentId?: string) => {
    if (!application || downloadBusyId) return;
    const key = documentId || "current-cv";
    setDownloadBusyId(key);
    setFeedback(null);
    const controller = new AbortController();
    try {
      await guard.downloadPrivateBlob(async (signal) => {
        const blob = documentId
          ? await downloadCompanyHistoricalDocument(application.id, documentId, signal)
          : await downloadCompanyApplicationCv(application.id, signal);
        return {
          blob,
          fileName: blob.name,
        };
      }, controller.signal);
      setFeedback({ kind: "ok", text: "Descarga privada de CV iniciada." });
    } catch (cause) {
      const normalized = normalizeApiError(cause);
      if (!normalized.isAborted) {
        setFeedback({ kind: "err", text: normalized.message });
      }
    } finally {
      setDownloadBusyId(null);
    }
  };

  const allowedTransitions = application ? getAllowedCompanyTransitions(application.status) : [];
  const sp = application?.user.studentProfile ?? null;
  const languages = formatLanguages(sp?.languages);

  return (
    <>
      <div className="company-workspace">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={comparisonIds.length >= 2
              ? `/company-vacancies/${encodeURIComponent(jobId)}/compare?${new URLSearchParams({ ids: comparisonIds.join(",") })}`
              : `/company-vacancies/${encodeURIComponent(jobId)}/applicants`}>
              <ArrowLeft className="size-4" aria-hidden="true" />
              Volver a postulantes
            </Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setReloadTick((tick) => tick + 1)}
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Actualizar
          </Button>
        </div>

        {loading && !application ? (
          <CompanyContentLoading title="Cargando expediente de postulación…" />
        ) : mismatchOrNotFound ? (
          <ErrorState
            title="Postulación no disponible"
            description="No encontramos esta postulación dentro de la vacante indicada o no cuentas con permisos para consultarla."
            retryLabel="Volver a candidatos"
            onRetry={() => setReloadTick((tick) => tick + 1)}
          />
        ) : error && !application ? (
          <ErrorState
            title="No pudimos cargar el detalle del candidato"
            description={error}
            onRetry={() => setReloadTick((tick) => tick + 1)}
          />
        ) : application ? (
          <>
            <header className="company-panel grid gap-3">
              <div className="company-page-heading company-page-heading--inside">
                <div className="company-page-heading__copy">
                  <h1 className="company-page-title">{candidateDisplayName(application)}</h1>
                  <p className="company-page-description">{sp?.major || "Carrera no especificada"} · {application.user.email}</p>
                  <p className="text-xs text-uam-muted">{jobTitle || "Vacante"}{jobStatus ? ` · ${JOB_STATUS_META[jobStatus].label}` : ""}</p>
                </div>
                <Badge variant={APPLICATION_STATUS_META[application.status].variant}>
                  {APPLICATION_STATUS_META[application.status].label}
                </Badge>
              </div>

              {autoClosedNotice && (
                <div
                  role="status"
                  aria-live="polite"
                  className="rounded-xl border border-primary/30 bg-[#E7F6F6] p-3 text-sm text-[#073F4B]"
                >
                  Se completaron todos los cupos disponibles de esta oportunidad. La vacante fue
                  cerrada automáticamente.
                </div>
              )}

              {feedback && (
                <div
                  role={feedback.kind === "err" ? "alert" : "status"}
                  aria-live="polite"
                  className={
                    feedback.kind === "err"
                      ? "rounded-xl border border-destructive/30 bg-[#FDEEEE] px-4 py-3 text-sm text-destructive"
                      : "rounded-xl border border-uam-success/30 bg-[#E9F5EE] px-4 py-3 text-sm text-uam-success"
                  }
                >
                  {feedback.text}
                </div>
              )}

              {application.status === "WITHDRAWN" ? (
                <p className="rounded-xl bg-[#F4F7F8] p-3 text-xs text-uam-muted">
                  Esta postulación fue retirada por la persona candidata. Permanece solo en lectura.
                </p>
              ) : allowedTransitions.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2 border-t border-[#DCE9EB] pt-3">
                  {allowedTransitions.includes("REVIEWING") && (
                    <Button
                      type="button"
                      loading={decisionBusy}
                      onClick={() => void handleConfirmDecision("REVIEWING")}
                    >
                      <UserCheck className="size-4" aria-hidden="true" />
                      Iniciar revisión
                    </Button>
                  )}
                  {allowedTransitions.includes("ACCEPTED") && (
                    <Button
                      type="button"
                      disabled={decisionBusy || (application.internshipEnabled && internship?.eligible !== true)}
                      onClick={() => setPendingDecision("ACCEPTED")}
                    >
                      <CheckCircle2 className="size-4" aria-hidden="true" />
                      Seleccionar candidato
                    </Button>
                  )}
                  {allowedTransitions.includes("REJECTED") && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={decisionBusy}
                      onClick={() => setPendingDecision("REJECTED")}
                      className="text-destructive hover:text-destructive"
                    >
                      <XCircle className="size-4" aria-hidden="true" />
                      No seleccionar
                    </Button>
                  )}
                </div>
              ) : (
                <p className="rounded-xl bg-[#F4F7F8] p-3 text-xs text-uam-muted">
                  Esta postulación ya cuenta con decisión definitiva ({APPLICATION_STATUS_META[application.status].label}).{" "}
                  {NON_CONTRACTUAL_DISCLAIMER}
                </p>
              )}
            </header>

            {application.status !== "WITHDRAWN" && <div className="company-panel"><DeclaredAvailability applicationId={application.id} /></div>}

            {application.internshipEnabled && internship?.applicable && <section className="company-panel grid gap-2">
              <h2 className="font-semibold">Pasantía</h2>
              {internship.eligible && <p className="text-sm">Candidatura elegible para selección.</p>}
              <InternshipProgress current={internship} />
              {internship.message && <Button type="button" variant="secondary" size="sm" className="justify-self-start"
                onClick={() => setReloadTick((tick) => tick + 1)}>Actualizar elegibilidad</Button>}
              {!internship.commitment?.cancelRequested && ["ACCEPTED_PENDING_START", "ACTIVE"].includes(internship.commitment?.status ?? "") &&
                <form className="grid gap-2" onSubmit={(event) => { event.preventDefault(); void submitInternshipCancellation(); }}>
                  <label className="grid gap-1 text-sm">Motivo de solicitud de cancelación
                    <textarea className="rounded-md border p-2" value={internshipReason} minLength={3} maxLength={1000} required
                      onChange={(event) => setInternshipReason(event.target.value)} />
                  </label>
                  <Button type="submit" variant="secondary" className="justify-self-start" loading={cancellingInternship}>Solicitar cancelación</Button>
                </form>}
            </section>}

            {application.academicGradesEnabled && application.status !== "WITHDRAWN" &&
              <AuthorizedGrades key={application.id} jobId={jobId}
                candidates={[{ id: application.id, name: candidateDisplayName(application) }]} />}
            <div className="grid gap-5 lg:grid-cols-2">
              <section className="company-panel grid content-start gap-4" aria-labelledby="profile-heading">
                <h2 id="profile-heading" className="text-base font-bold text-[#073F4B]">
                  Perfil académico y profesional
                </h2>
                <dl className="grid gap-2 text-sm">
                  <div className="flex flex-wrap justify-between gap-2 border-b border-[#EEF4F5] py-1.5">
                    <dt className="text-uam-muted">Tipo de perfil</dt>
                    <dd className="font-medium text-[#142E38]">
                      {application.user.role === "ALUMNI" ? "Egresado UAM" : "Estudiante UAM"}
                    </dd>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 border-b border-[#EEF4F5] py-1.5">
                    <dt className="text-uam-muted">Carrera</dt>
                    <dd className="font-medium text-[#142E38]">
                      {sp?.major || "No especificada"}
                    </dd>
                  </div>
                  {sp?.graduationYear && (
                    <div className="flex flex-wrap justify-between gap-2 border-b border-[#EEF4F5] py-1.5">
                      <dt className="text-uam-muted">Año de graduación</dt>
                      <dd className="font-medium text-[#142E38]">{sp.graduationYear}</dd>
                    </div>
                  )}
                  {sp?.preferredCity && (
                    <div className="flex flex-wrap justify-between gap-2 border-b border-[#EEF4F5] py-1.5">
                      <dt className="text-uam-muted">Ciudad preferida</dt>
                      <dd className="font-medium text-[#142E38]">{sp.preferredCity}</dd>
                    </div>
                  )}
                  {sp?.availability && (
                    <div className="flex flex-wrap justify-between gap-2 border-b border-[#EEF4F5] py-1.5">
                      <dt className="text-uam-muted">Disponibilidad</dt>
                      <dd className="font-medium text-[#142E38]">{sp.availability}</dd>
                    </div>
                  )}
                </dl>

                {sp?.experience && (
                  <div className="grid gap-1">
                    <h3 className="text-xs font-semibold text-uam-muted uppercase">Experiencia</h3>
                    <p className="whitespace-pre-line text-sm text-[#142E38]">{sp.experience}</p>
                  </div>
                )}

                {sp?.skills && sp.skills.length > 0 && (
                  <div className="grid gap-1.5">
                    <h3 className="text-xs font-semibold text-uam-muted uppercase">Competencias</h3>
                    <div className="flex flex-wrap gap-1.5">
                      {sp.skills.map((skill) => (
                        <Badge key={skill} variant="brand">
                          {skill}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                {languages.length > 0 && (
                  <div className="grid gap-1.5">
                    <h3 className="text-xs font-semibold text-uam-muted uppercase">Idiomas</h3>
                    <div className="flex flex-wrap gap-1.5">
                      {languages.map((lang) => (
                        <Badge key={`${lang.language}-${lang.level}`} variant="neutral">
                          {lang.language} {lang.level ? `(${lang.level})` : ""}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              <section className="company-panel grid content-start gap-4" aria-labelledby="cv-history-heading">
                <div className="flex items-center gap-2">
                  <FileText className="size-4 text-primary" aria-hidden="true" />
                  <h2 id="cv-history-heading" className="text-base font-bold text-[#073F4B]">
                    CV privado y trazabilidad
                  </h2>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DCE9EB] bg-[#F8FBFB] p-3.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[#142E38]">
                      {application.cvDocument?.originalName || "Currículum adjunto"}
                    </p>
                    <p className="text-xs text-uam-muted">
                      Descarga autorizada privada (Bearer D02, sin enlace público).
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    loading={downloadBusyId === "current-cv"}
                    disabled={Boolean(downloadBusyId) || (!application.cvDocument && !application.appliedCvUrl)}
                    onClick={() => void handleDownloadCv()}
                  >
                    <Download className="size-4" aria-hidden="true" />
                    Descargar CV{cvFormatLabel(application.cvDocument?.mimeType) ? ` (${cvFormatLabel(application.cvDocument?.mimeType)})` : ""}
                  </Button>
                </div>

                {history && history.documents.length > 1 && (
                  <div className="grid gap-2">
                    <h3 className="text-xs font-semibold text-uam-muted uppercase">
                      Documentos históricos vinculados
                    </h3>
                    <ul className="grid gap-2">
                      {history.documents.map((doc) => (
                        <li
                          key={doc.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#DCE9EB] px-3 py-2 text-xs"
                        >
                          <span className="truncate font-medium text-[#142E38]">
                            {doc.originalName}
                          </span>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            loading={downloadBusyId === doc.id}
                            disabled={Boolean(downloadBusyId)}
                            onClick={() => void handleDownloadCv(doc.id)}
                          >
                            <Download className="size-3.5" aria-hidden="true" />
                            Descargar
                          </Button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="grid gap-2 border-t border-[#DCE9EB] pt-3">
                  <div className="flex items-center gap-1.5">
                    <History className="size-4 text-primary" aria-hidden="true" />
                    <h3 className="text-sm font-semibold text-[#073F4B]">Historial auditable</h3>
                  </div>
                  {history && history.events.length > 0 ? (
                    <ol className="grid gap-2">
                      {history.events.map((ev) => (
                        <li
                          key={ev.id}
                          className="rounded-lg border border-[#EEF4F5] bg-[#FBFDFE] p-2.5 text-xs"
                        >
                          <p className="font-semibold text-[#142E38]">
                            {ev.fromStatus
                              ? `${APPLICATION_STATUS_META[ev.fromStatus].label} → ${ev.toStatus ? APPLICATION_STATUS_META[ev.toStatus].label : ev.eventType}`
                              : ev.toStatus
                                ? `Postulación registrada (${APPLICATION_STATUS_META[ev.toStatus].label})`
                                : ev.eventType}
                          </p>
                          <p className="text-uam-muted">
                            {ev.actor.name} · {formatCompanyDateTime(ev.createdAt)}
                          </p>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="text-xs text-uam-muted">Sin eventos registrados aún.</p>
                  )}
                </div>
              </section>
            </div>
          </>
        ) : null}
      </div>

      <Dialog
        open={Boolean(pendingDecision)}
        onOpenChange={(open) => !open && setPendingDecision(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {pendingDecision === "ACCEPTED"
                ? "Confirmar selección de candidato"
                : "Confirmar cierre como no seleccionada"}
            </DialogTitle>
            <DialogDescription>
              {pendingDecision === "ACCEPTED"
                ? `Marcarás a ${application ? candidateDisplayName(application) : "esta persona"} como Seleccionada. Esta decisión es definitiva y notificará al participante.`
                : `La postulación de ${application ? candidateDisplayName(application) : "esta persona"} concluirá como No seleccionada. Esta decisión es definitiva.`}
            </DialogDescription>
          </DialogHeader>
          {pendingDecision === "ACCEPTED" && (
            <div className="flex items-start gap-2 rounded-xl bg-[#FFF4DB] p-3 text-xs text-[#8A5400]">
              <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{NON_CONTRACTUAL_DISCLAIMER}</span>
            </div>
          )}
          <DialogFooter className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={decisionBusy}
              onClick={() => setPendingDecision(null)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant={pendingDecision === "REJECTED" ? "destructive" : "primary"}
              loading={decisionBusy}
              onClick={() => pendingDecision && void handleConfirmDecision(pendingDecision)}
            >
              Confirmar decisión
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
