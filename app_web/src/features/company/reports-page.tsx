"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Download, RefreshCw } from "lucide-react";

import { CompanyLayout } from "@/components/layout/company-layout";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { normalizeApiError } from "@/lib/api";

import {
  exportCompanyReportXlsx,
  getCompanyReports,
  type CompanyReportsData,
} from "./reports-api";
import { useCompanySessionGuard } from "./session-guard";
import { formatCompanyDate, formatCompanyDateTime, JOB_STATUS_META } from "./status-labels";

export function CompanyReportsPage() {
  const guard = useCompanySessionGuard();
  const [page, setPage] = useState(1);
  const [data, setData] = useState<CompanyReportsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportFeedback, setExportFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(
    null,
  );
  const [reloadTick, setReloadTick] = useState(0);

  const loadReports = useCallback(
    async (signal: AbortSignal) => {
      const snapshot = guard.capture();
      if (!snapshot) return;
      setLoading(true);
      setError(null);
      try {
        const res = await getCompanyReports(page, signal);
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
    [guard, page],
  );

  useEffect(() => {
    const controller = new AbortController();
    const task = Promise.resolve().then(() => {
      if (!controller.signal.aborted) void loadReports(controller.signal);
    });
    void task;
    return () => controller.abort();
  }, [loadReports, reloadTick]);

  const handleExportExcel = async () => {
    if (exporting) return;
    setExporting(true);
    setExportFeedback(null);
    const controller = new AbortController();
    try {
      await guard.downloadPrivateBlob(async (signal) => {
        const blob = await exportCompanyReportXlsx(signal);
        return { blob, fileName: "UAM-Connect-reporte.xlsx" };
      }, controller.signal);
      setExportFeedback({
        kind: "ok",
        text: "Reporte Excel (UAM-Connect-reporte.xlsx) descargado correctamente.",
      });
    } catch (cause) {
      const normalized = normalizeApiError(cause);
      if (!normalized.isAborted) {
        setExportFeedback({ kind: "err", text: normalized.message });
      }
    } finally {
      setExporting(false);
    }
  };

  const appsByStatus = data?.summary.applicationsByStatus ?? {};
  const totalApps = Object.values(appsByStatus).reduce((sum, count) => sum + (count ?? 0), 0);

  return (
    <CompanyLayout activeItem="reports" section="Reportes">
      <div className="company-workspace">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid gap-1">
            <p className="text-xs font-semibold text-primary uppercase">
              Espacio empresa / Reportes
            </p>
            <h1 className="text-2xl font-bold text-[#073F4B] sm:text-3xl">
              Reportes de reclutamiento
            </h1>
            <p className="text-sm text-uam-muted">
              {data
                ? `Generado el ${formatCompanyDateTime(data.generatedAt)} · Una selección en UAM Connect no confirma una contratación formal.`
                : "Analiza el avance de tus vacantes y exporta el informe oficial en formato Excel."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setReloadTick((tick) => tick + 1)}
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              Actualizar
            </Button>
            <Button
              type="button"
              size="sm"
              loading={exporting}
              onClick={() => void handleExportExcel()}
            >
              <Download className="size-4" aria-hidden="true" />
              Exportar Excel (.xlsx)
            </Button>
          </div>
        </header>

        {exportFeedback && (
          <div
            role={exportFeedback.kind === "err" ? "alert" : "status"}
            aria-live="polite"
            className={
              exportFeedback.kind === "err"
                ? "rounded-xl border border-destructive/30 bg-[#FDEEEE] px-4 py-3 text-sm text-destructive"
                : "rounded-xl border border-uam-success/30 bg-[#E9F5EE] px-4 py-3 text-sm text-uam-success"
            }
          >
            {exportFeedback.text}
          </div>
        )}

        {loading && !data ? (
          <LoadingState title="Generando reporte empresarial..." />
        ) : error && !data ? (
          <ErrorState
            title="No pudimos cargar tus reportes"
            description={error}
            onRetry={() => setReloadTick((tick) => tick + 1)}
          />
        ) : data ? (
          <>
            <section
              aria-label="Resumen de métricas de postulaciones"
              className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
            >
              {[
                { label: "Vacantes totales", value: data.pagination.total },
                { label: "Postulaciones", value: totalApps },
                { label: "Recibidas", value: appsByStatus.PENDING ?? 0 },
                { label: "En revisión", value: appsByStatus.REVIEWING ?? 0 },
                { label: "Seleccionadas", value: appsByStatus.ACCEPTED ?? 0 },
                { label: "Retiradas", value: appsByStatus.WITHDRAWN ?? 0 },
              ].map((item) => (
                <div key={item.label} className="company-panel grid gap-1 p-3.5">
                  <span className="text-xs text-uam-muted">{item.label}</span>
                  <strong className="text-2xl font-bold text-[#073F4B] tabular-nums">
                    {item.value}
                  </strong>
                </div>
              ))}
            </section>

            <section className="company-panel grid gap-4" aria-labelledby="report-vacancies-heading">
              <h2 id="report-vacancies-heading" className="text-base font-bold text-[#073F4B]">
                Desglose por vacante
              </h2>

              {data.jobs.length === 0 ? (
                <EmptyState
                  title="Todavía no hay vacantes registradas"
                  description="Publica tu primera vacante para visualizar estadísticas por proceso."
                  action={
                    <Button asChild size="sm">
                      <Link href="/company-vacancies/new">Crear vacante</Link>
                    </Button>
                  }
                />
              ) : (
                <ul className="grid gap-3">
                  {data.jobs.map((job) => {
                    const statusMeta = JOB_STATUS_META[job.status];
                    const counts = job.applicationsByStatus ?? {};
                    return (
                      <li
                        key={job.id}
                        className="grid gap-3 rounded-xl border border-[#DCE9EB] p-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <strong className="text-sm font-semibold text-[#142E38]">
                                {job.title}
                              </strong>
                              <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                            </div>
                            <p className="text-xs text-uam-muted">
                              Creada el {formatCompanyDate(job.createdAt)}
                            </p>
                          </div>
                          <Button asChild variant="outline" size="sm">
                            <Link
                              href={`/company-vacancies/${encodeURIComponent(job.id)}/applicants`}
                            >
                              Ver postulantes
                            </Link>
                          </Button>
                        </div>

                        <dl className="grid grid-cols-2 gap-2 rounded-lg bg-[#F4F7F8] p-2.5 text-xs sm:grid-cols-5">
                          <div>
                            <dt className="text-uam-muted">Recibidas</dt>
                            <dd className="font-semibold text-[#142E38]">{counts.PENDING ?? 0}</dd>
                          </div>
                          <div>
                            <dt className="text-uam-muted">En revisión</dt>
                            <dd className="font-semibold text-[#142E38]">
                              {counts.REVIEWING ?? 0}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-uam-muted">Seleccionadas</dt>
                            <dd className="font-semibold text-[#142E38]">{counts.ACCEPTED ?? 0}</dd>
                          </div>
                          <div>
                            <dt className="text-uam-muted">No seleccionadas</dt>
                            <dd className="font-semibold text-[#142E38]">{counts.REJECTED ?? 0}</dd>
                          </div>
                          <div>
                            <dt className="text-uam-muted">Retiradas</dt>
                            <dd className="font-semibold text-[#142E38]">
                              {counts.WITHDRAWN ?? 0}
                            </dd>
                          </div>
                        </dl>
                      </li>
                    );
                  })}
                </ul>
              )}

              {data.pagination.totalPages > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DCE9EB] pt-3">
                  <p className="text-xs text-uam-muted">
                    Página {data.pagination.page} de {data.pagination.totalPages}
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
                      disabled={page >= data.pagination.totalPages || loading}
                      onClick={() =>
                        setPage((p) => Math.min(data.pagination.totalPages, p + 1))
                      }
                    >
                      Siguiente
                    </Button>
                  </div>
                </div>
              )}
            </section>
          </>
        ) : null}
      </div>
    </CompanyLayout>
  );
}
