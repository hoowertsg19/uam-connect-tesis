"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Archive,
  BriefcaseBusiness,
  Edit3,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { normalizeApiError } from "@/lib/api";
import type { JobStatus } from "@/types/company";

import { useCompanySessionGuard } from "../session-guard";
import {
  formatCompanyDate,
  JOB_STATUS_META,
  MODALITY_LABELS,
  OPPORTUNITY_TYPE_LABELS,
} from "../status-labels";
import {
  deleteDraftCompanyJob,
  discardCompanyJobRevision,
  listCompanyJobs,
  reviseCompanyJob,
  updateCompanyJobStatus,
} from "./api";
import type { VacancyItem } from "./types";
import { isDraftDeletable, validateArchiveReason } from "./validation";

const STATUS_TABS: Array<{ value: JobStatus | ""; label: string }> = [
  { value: "", label: "Todas" },
  { value: "OPEN", label: "Activas" },
  { value: "PENDING_APPROVAL", label: "En revisión" },
  { value: "DRAFT", label: "Borradores" },
  { value: "PAUSED", label: "Pausadas" },
  { value: "CLOSED", label: "Cerradas" },
  { value: "REJECTED", label: "Rechazadas" },
  { value: "ARCHIVED", label: "Archivadas" },
];

function parseInitialStatus(raw: string | null): JobStatus | "" {
  const upper = (raw ?? "").trim().toUpperCase();
  const valid = STATUS_TABS.find((t) => t.value === upper);
  return valid ? valid.value : "";
}

export function VacancyListView() {
  const searchParams = useSearchParams();
  const guard = useCompanySessionGuard();

  const [statusFilter, setStatusFilter] = useState<JobStatus | "">(() =>
    parseInitialStatus(searchParams.get("status")),
  );
  const [query, setQuery] = useState("");
  const [jobs, setJobs] = useState<VacancyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [inFlightJobId, setInFlightJobId] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // Modals
  const [archiveTarget, setArchiveTarget] = useState<VacancyItem | null>(null);
  const [archiveReason, setArchiveReason] = useState("");
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<VacancyItem | null>(null);

  const loadJobs = useCallback(
    async (signal: AbortSignal) => {
      const snapshot = guard.capture();
      if (!snapshot) return;
      setLoading(true);
      setError(null);
      try {
        const list = await listCompanyJobs(statusFilter, signal);
        if (!guard.isActive(snapshot) || signal.aborted) return;
        setJobs(list);
      } catch (cause) {
        if (!guard.isActive(snapshot) || signal.aborted) return;
        const normalized = normalizeApiError(cause);
        if (!normalized.isAborted) setError(normalized.message);
      } finally {
        if (guard.isActive(snapshot) && !signal.aborted) setLoading(false);
      }
    },
    [guard, statusFilter],
  );

  useEffect(() => {
    const controller = new AbortController();
    const task = Promise.resolve().then(() => {
      if (!controller.signal.aborted) void loadJobs(controller.signal);
    });
    void task;
    return () => controller.abort();
  }, [loadJobs, reloadTick]);

  const runJobAction = async (
    jobId: string,
    task: (signal: AbortSignal) => Promise<string>,
  ) => {
    if (inFlightJobId) return;
    const request = guard.beginRequest();
    if (!request) return;
    const { snapshot, signal, finish } = request;
    setInFlightJobId(jobId);
    setActionNotice(null);
    try {
      const message = await task(signal);
      if (!guard.isActive(snapshot)) return;
      setActionNotice({ kind: "ok", text: message });
      setReloadTick((tick) => tick + 1);
    } catch (cause) {
      if (!guard.isActive(snapshot)) return;
      const normalized = normalizeApiError(cause);
      setActionNotice({ kind: "err", text: normalized.message });
      if (normalized.status === 409) {
        setReloadTick((tick) => tick + 1);
      }
    } finally {
      finish();
      if (guard.isActive(snapshot)) setInFlightJobId(null);
    }
  };

  const handleConfirmArchive = async () => {
    if (!archiveTarget) return;
    const validationError = validateArchiveReason(archiveReason);
    if (validationError) {
      setArchiveError(validationError);
      return;
    }
    setArchiveError(null);
    const targetId = archiveTarget.id;
    await runJobAction(targetId, async (signal) => {
      await updateCompanyJobStatus(
        targetId,
        { status: "ARCHIVED", reason: archiveReason.trim() },
        signal,
      );
      setArchiveTarget(null);
      setArchiveReason("");
      return "Oportunidad archivada correctamente.";
    });
  };

  const handleConfirmDeleteDraft = async () => {
    if (!deleteTarget) return;
    const targetId = deleteTarget.id;
    await runJobAction(targetId, async (signal) => {
      await deleteDraftCompanyJob(targetId, signal);
      setDeleteTarget(null);
      return "Borrador eliminado permanentemente.";
    });
  };

  const filteredJobs = query.trim()
    ? jobs.filter((job) => {
        const needle = query.trim().toLowerCase();
        return (
          job.title.toLowerCase().includes(needle) ||
          job.location.toLowerCase().includes(needle) ||
          job.sector.toLowerCase().includes(needle)
        );
      })
    : jobs;

  return (
    <>
      <div className="company-workspace">
        <CompanyPageHeader section="vacancies" title="Gestión de vacantes"
          description="Crea oportunidades, envíalas a revisión y consulta el estado de cada publicación."
          actions={<>
            <Button
              type="button"
              variant="outline"
              onClick={() => setReloadTick((tick) => tick + 1)}
              aria-label="Actualizar vacantes"
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              Actualizar
            </Button>
            <Button asChild>
              <Link href="/company-vacancies/new">
                <Plus className="size-4" aria-hidden="true" />
                Nueva vacante
              </Link>
            </Button>
          </>}
        />

        <section className="company-panel company-list-panel" aria-label="Listado de vacantes">
          <div className="company-list-tools">
            <div>
              <h2 className="company-section-title">Tus oportunidades</h2>
              {!loading && !error && <p className="company-list-count" role="status">
                <strong>{filteredJobs.length}</strong> {filteredJobs.length === 1 ? "vacante visible" : "vacantes visibles"}
              </p>}
            </div>
            <div className="company-list-search relative">
              <Label htmlFor="vacancy-search" className="sr-only">Buscar vacantes por título, sector o ubicación</Label>
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-uam-muted" aria-hidden="true" />
              <Input id="vacancy-search" placeholder="Buscar por título, sector o ubicación..."
                value={query} onChange={(event) => setQuery(event.target.value)} className="pl-9" />
            </div>
          </div>
          <div className="company-list-toolbar">
            <div className="company-filters" role="group" aria-label="Filtrar vacantes por estado">
              {STATUS_TABS.map((tab) => (
                <Button key={tab.label} type="button" size="sm" variant="ghost"
                  aria-pressed={statusFilter === tab.value} onClick={() => setStatusFilter(tab.value)}>
                  {tab.label}
                </Button>
              ))}
            </div>
          </div>

        {actionNotice && (
          <div
            role={actionNotice.kind === "err" ? "alert" : "status"}
            aria-live="polite"
            className={
              actionNotice.kind === "err"
                ? "rounded-xl border border-destructive/30 bg-[#FDEEEE] px-4 py-3 text-sm text-destructive"
                : "rounded-xl border border-uam-success/30 bg-[#E9F5EE] px-4 py-3 text-sm text-uam-success"
            }
          >
            {actionNotice.text}
          </div>
        )}

        {loading && jobs.length === 0 ? (
          <CompanyContentLoading title="Cargando tus vacantes…" />
        ) : error && jobs.length === 0 ? (
          <ErrorState
            title="No pudimos cargar tus vacantes"
            description={error}
            onRetry={() => setReloadTick((tick) => tick + 1)}
          />
        ) : filteredJobs.length === 0 ? (
          <EmptyState
            className="company-empty"
            icon={<BriefcaseBusiness size={22} aria-hidden="true" />}
            title={statusFilter || query.trim() ? "No hay vacantes que coincidan" : "Aún no hay vacantes"}
            description={statusFilter || query.trim()
              ? "Prueba otro estado o cambia el texto de búsqueda."
              : "Crea una vacante o pasantía. Puedes guardarla como borrador y enviarla a revisión cuando esté lista."}
            action={
              <Button asChild>
                <Link href="/company-vacancies/new">{statusFilter || query.trim() ? "Crear vacante" : "Crear primera vacante"}</Link>
              </Button>
            }
          />
        ) : (
          <ul className="company-list" aria-busy={loading}>
            {filteredJobs.map((job) => {
              const statusMeta = JOB_STATUS_META[job.status];
              const busy = inFlightJobId === job.id;
              const lockedInReview = job.status === "PENDING_APPROVAL";
              const canArchive = ["OPEN", "PAUSED", "CLOSED", "REJECTED"].includes(job.status);
              const canDeleteDraft = isDraftDeletable(job);

              return (
                <li key={job.id} className="company-record">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="company-record-identity">
                      <span className="company-record-icon" aria-hidden="true"><BriefcaseBusiness /></span>
                      <div className="grid min-w-0 gap-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-bold text-[#073F4B]">
                          {job.title || "Borrador sin título"}
                        </h3>
                        <Badge variant={statusMeta.variant}>{job.reactivationReviewRequired && ["OPEN", "PAUSED"].includes(job.status) ? "Requiere revisión para volver al catálogo" : statusMeta.label}</Badge>
                        <Badge variant="brand">
                          {OPPORTUNITY_TYPE_LABELS[job.opportunityType]}
                        </Badge>
                        {job.versionNumber > 0 && (
                          <Badge variant="neutral">v{job.versionNumber}</Badge>
                        )}
                      </div>
                      <p className="text-xs text-uam-muted">
                        {MODALITY_LABELS[job.modality]} · {job.location || "Sin ubicación"} ·
                        Actualizada el {formatCompanyDate(job.updatedAt)}
                      </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button asChild variant="secondary" size="sm">
                        <Link href={`/company-vacancies/${encodeURIComponent(job.id)}`}>
                          <Edit3 className="size-3.5" aria-hidden="true" />
                          {lockedInReview ? "Ver detalle" : "Abrir / Editar"}
                        </Link>
                      </Button>
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/company-vacancies/${encodeURIComponent(job.id)}/applicants`}>
                          <Users className="size-3.5" aria-hidden="true" />
                          Candidatos ({job.applicationStats.total})
                        </Link>
                      </Button>
                    </div>
                  </div>

                  <div className="company-record-facts grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div>
                      <span className="block text-uam-muted">Cupos</span>
                      <strong className="text-[#142E38]">
                        {job.capacity.acceptedApplications} / {job.capacity.slotsAvailable} cubiertos
                      </strong>
                    </div>
                    <div>
                      <span className="block text-uam-muted">Límite postulaciones</span>
                      <strong className="text-[#142E38]">
                        {job.applicationStats.active} / {job.capacity.applicationLimit}
                      </strong>
                    </div>
                    <div>
                      <span className="block text-uam-muted">Pendientes / Revisión</span>
                      <strong className="text-[#142E38]">
                        {job.applicationStats.pending} / {job.applicationStats.reviewing}
                      </strong>
                    </div>
                    <div>
                      <span className="block text-uam-muted">Fecha límite</span>
                      <strong className="text-[#142E38]">
                        {job.applicationDeadline
                          ? formatCompanyDate(job.applicationDeadline)
                          : "Sin cierre"}
                      </strong>
                    </div>
                  </div>

                  {lockedInReview && (
                    <p className="text-xs font-medium text-[#8A5400]">
                      Bloqueada temporalmente mientras administración UAM completa la revisión
                      institucional (CA-04).
                    </p>
                  )}

                  <div className="flex flex-wrap gap-2 border-t border-[#DCE9EB] pt-3">
                    {job.status === "OPEN" && (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={Boolean(inFlightJobId)}
                          loading={busy}
                          onClick={() =>
                            void runJobAction(job.id, async (signal) => {
                              await updateCompanyJobStatus(job.id, { status: "PAUSED" }, signal);
                              return "Oportunidad pausada.";
                            })
                          }
                        >
                          <PauseCircle className="size-3.5" aria-hidden="true" />
                          Pausar
                        </Button>
                        {job.currentVersionId && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={Boolean(inFlightJobId)}
                            loading={busy}
                            onClick={() =>
                              void runJobAction(job.id, async (signal) => {
                                await reviseCompanyJob(
                                  job.id,
                                  "Inicio de revisión material desde panel de vacantes.",
                                  signal,
                                );
                                return "Oportunidad pausada para revisión material. Ahora puedes editarla y reenviarla.";
                              })
                            }
                          >
                            Iniciar revisión material
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={Boolean(inFlightJobId)}
                          loading={busy}
                          onClick={() =>
                            void runJobAction(job.id, async (signal) => {
                              await updateCompanyJobStatus(job.id, { status: "CLOSED" }, signal);
                              return "Oportunidad cerrada operativamente.";
                            })
                          }
                        >
                          <XCircle className="size-3.5" aria-hidden="true" />
                          Cerrar
                        </Button>
                      </>
                    )}

                    {job.status === "PAUSED" && (
                      <>
                        {!job.reactivationReviewRequired && <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={Boolean(inFlightJobId)}
                          loading={busy}
                          onClick={() =>
                            void runJobAction(job.id, async (signal) => {
                              await updateCompanyJobStatus(job.id, { status: "OPEN" }, signal);
                              return "Oportunidad reanudada.";
                            })
                          }
                        >
                          <PlayCircle className="size-3.5" aria-hidden="true" />
                          Reanudar
                        </Button>}
                        {job.currentVersionId && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={Boolean(inFlightJobId)}
                            loading={busy}
                            onClick={() =>
                              void runJobAction(job.id, async (signal) => {
                                await discardCompanyJobRevision(job.id, signal);
                                return "Cambios descartados; se restauró la versión aprobada.";
                              })
                            }
                          >
                            <RotateCcw className="size-3.5" aria-hidden="true" />
                            Descartar cambios
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={Boolean(inFlightJobId)}
                          loading={busy}
                          onClick={() =>
                            void runJobAction(job.id, async (signal) => {
                              await updateCompanyJobStatus(job.id, { status: "CLOSED" }, signal);
                              return "Oportunidad cerrada.";
                            })
                          }
                        >
                          <XCircle className="size-3.5" aria-hidden="true" />
                          Cerrar
                        </Button>
                      </>
                    )}

                    {canArchive && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={Boolean(inFlightJobId)}
                        onClick={() => {
                          setArchiveTarget(job);
                          setArchiveReason("");
                          setArchiveError(null);
                        }}
                      >
                        <Archive className="size-3.5" aria-hidden="true" />
                        Archivar
                      </Button>
                    )}

                    {canDeleteDraft && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={Boolean(inFlightJobId)}
                        onClick={() => setDeleteTarget(job)}
                        className="text-destructive hover:text-destructive"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                        Eliminar borrador
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        </section>
      </div>

      <Dialog
        open={Boolean(archiveTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setArchiveTarget(null);
            setArchiveReason("");
            setArchiveError(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Archivar oportunidad</DialogTitle>
            <DialogDescription>
              Indica un motivo de al menos 5 caracteres. Una oportunidad archivada conserva su
              trazabilidad histórica.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2 py-2">
            <Label htmlFor="archive-reason">Motivo de archivo</Label>
            <textarea
              id="archive-reason"
              rows={3}
              className="company-textarea"
              placeholder="Ej. Vacante cubierta internamente tras concluir el periodo."
              value={archiveReason}
              onChange={(e) => {
                setArchiveReason(e.target.value);
                setArchiveError(null);
              }}
            />
            {archiveError && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {archiveError}
              </p>
            )}
          </div>
          <DialogFooter className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setArchiveTarget(null)}
              disabled={Boolean(inFlightJobId)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              loading={Boolean(inFlightJobId)}
              onClick={() => void handleConfirmArchive()}
            >
              Confirmar archivo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Eliminar borrador sin publicar?</DialogTitle>
            <DialogDescription>
              Esta acción elimina permanentemente el borrador «
              {deleteTarget?.title || "Sin título"}». Solo aplica a borradores sin publicación ni
              postulaciones (RN-12).
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={Boolean(inFlightJobId)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              loading={Boolean(inFlightJobId)}
              onClick={() => void handleConfirmDeleteDraft()}
            >
              Eliminar borrador
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
