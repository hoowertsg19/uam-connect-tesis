"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ChartNoAxesColumn, Download, RefreshCw } from "lucide-react";

import { CompanyContentLoading, CompanyMetricStrip, CompanyPageHeader } from "@/components/layout/company-workspace";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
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

const reportStatuses = [
  ["PENDING", "Recibidas"],
  ["REVIEWING", "En revisión"],
  ["ACCEPTED", "Seleccionadas"],
  ["REJECTED", "No seleccionadas"],
  ["WITHDRAWN", "Retiradas"],
] as const;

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
      <div className="company-workspace">
        <CompanyPageHeader section="reports" title="Reportes de reclutamiento"
          description="Consulta el avance de tus vacantes y exporta el informe en Excel."
          actions={<>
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
          </>}
        />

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
          <CompanyContentLoading title="Generando reporte empresarial…" />
        ) : error && !data ? (
          <ErrorState
            title="No pudimos cargar tus reportes"
            description={error}
            onRetry={() => setReloadTick((tick) => tick + 1)}
          />
        ) : data ? (
          <>
            <section className="company-panel company-report-overview" aria-labelledby="report-summary-heading" aria-busy={loading}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h2 id="report-summary-heading" className="company-section-title">Resumen de reclutamiento</h2>
                <p className="text-xs text-uam-muted">Generado el <time dateTime={data.generatedAt}>{formatCompanyDateTime(data.generatedAt)}</time></p>
              </div>
              <CompanyMetricStrip label="Resumen de métricas de postulaciones" metrics={[
                 { label: "Vacantes totales", value: data.pagination.total },
                 { label: "Postulaciones", value: totalApps },
                 { label: "Seleccionadas", value: appsByStatus.ACCEPTED ?? 0 },
              ]} />
              <div className="company-report-breakdown">
                <h3 className="font-semibold text-uam-heading">Postulaciones por estado</h3>
                {totalApps > 0 && <div className="company-report-track" aria-hidden="true">
                  {reportStatuses.map(([status]) => {
                    const count = appsByStatus[status] ?? 0;
                    return count > 0 ? <span key={status} data-status={status} style={{ flexGrow: count }} /> : null;
                  })}
                </div>}
                <dl className="company-report-legend">
                  {reportStatuses.map(([status, label]) => (
                    <div key={status}>
                      <dt><span data-status={status} aria-hidden="true" />{label}</dt>
                      <dd>{appsByStatus[status] ?? 0}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <p className="text-xs text-uam-muted">Una selección en UAM Connect no confirma una contratación formal.</p>
            </section>

            <section className="company-panel grid gap-4" aria-labelledby="report-vacancies-heading">
              <h2 id="report-vacancies-heading" className="company-section-title">
                Desglose por vacante
              </h2>

              {data.jobs.length === 0 ? (
                <EmptyState
                  className="company-empty"
                  icon={<ChartNoAxesColumn size={22} aria-hidden="true" />}
                  title="Todavía no hay vacantes registradas"
                  description="Publica tu primera vacante para visualizar estadísticas por proceso."
                  action={
                    <Button asChild size="sm">
                      <Link href="/company-vacancies/new">Crear vacante</Link>
                    </Button>
                  }
                />
              ) : (
                <ul className="company-list">
                  {data.jobs.map((job) => {
                    const statusMeta = JOB_STATUS_META[job.status];
                    const counts = job.applicationsByStatus ?? {};
                    return (
                      <li
                        key={job.id}
                        className="company-record"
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

                        <dl className="company-record-facts grid grid-cols-2 gap-3 sm:grid-cols-5">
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
  );
}
