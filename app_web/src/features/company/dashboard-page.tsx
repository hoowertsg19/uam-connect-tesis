"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Briefcase,
  Building2,
  Plus,
  RefreshCw,
  Users,
} from "lucide-react";

import { CompanyLayout } from "@/components/layout/company-layout";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { normalizeApiError } from "@/lib/api";
import type { CompanyDashboardData } from "@/types/company";

import { CompanyDashboardActivity } from "./dashboard-activity";
import { getCompanyDashboard, type DashboardCandidateFilter } from "./company-api";
import { useCompanySessionGuard } from "./session-guard";
import { APPLICATION_STATUS_META, formatCompanyDate } from "./status-labels";

const CANDIDATE_FILTERS: Array<{ value: DashboardCandidateFilter; label: string }> = [
  { value: "", label: "Todos" },
  { value: "PENDING", label: "Recibidas" },
  { value: "REVIEWING", label: "En revisión" },
  { value: "ACCEPTED", label: "Seleccionadas" },
  { value: "REJECTED", label: "No seleccionadas" },
];

export function CompanyDashboardPage() {
  const guard = useCompanySessionGuard();
  const [candidateStatus, setCandidateStatus] = useState<DashboardCandidateFilter>("");
  const [candidatesPage, setCandidatesPage] = useState(1);
  const [data, setData] = useState<CompanyDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const loadDashboard = useCallback(
    async (signal: AbortSignal) => {
      const snapshot = guard.capture();
      if (!snapshot) return;
      setLoading(true);
      setError(null);
      try {
        const result = await getCompanyDashboard(
          { candidatesPage, candidateStatus },
          signal,
        );
        if (!guard.isActive(snapshot) || signal.aborted) return;
        setData(result);
      } catch (cause) {
        if (!guard.isActive(snapshot) || signal.aborted) return;
        const normalized = normalizeApiError(cause);
        if (!normalized.isAborted) {
          setError(normalized.message);
        }
      } finally {
        if (guard.isActive(snapshot) && !signal.aborted) {
          setLoading(false);
        }
      }
    },
    [candidateStatus, candidatesPage, guard],
  );

  useEffect(() => {
    const controller = new AbortController();
    const task = Promise.resolve().then(() => {
      if (!controller.signal.aborted) void loadDashboard(controller.signal);
    });
    void task;
    return () => controller.abort();
  }, [loadDashboard, reloadTick]);

  const handleFilterChange = (next: DashboardCandidateFilter) => {
    setCandidateStatus(next);
    setCandidatesPage(1);
  };

  return (
    <CompanyLayout activeItem="dashboard" section="Inicio">
      <div className="company-workspace">
        <section className="company-hero" aria-label="Resumen empresarial">
          <div className="grid gap-2">
            <p className="text-xs font-semibold tracking-wider text-[#9BEFF2] uppercase">
              UAM Connect · Espacio empresarial
            </p>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {data?.companyName ? `Hola, ${data.companyName}` : "Panel de reclutamiento"}
            </h1>
            <p className="max-w-2xl text-sm text-[#DDF6F7]">
              Administra tus vacantes, evalúa postulaciones UAM con trazabilidad y exporta
              reportes de tu proceso.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {data?.employmentEnabled && <Button asChild size="lg" className="bg-white text-[#073F4B] hover:bg-[#E7F6F6]">
              <Link href="/company-internships"><Users aria-hidden="true" />Mis pasantes</Link>
            </Button>}
            <Button asChild size="lg" className="bg-white text-[#073F4B] hover:bg-[#E7F6F6]">
              <Link href="/company-vacancies/new">
                <Plus aria-hidden="true" data-icon="inline-start" />
                Nueva vacante
              </Link>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="border-white/40 bg-transparent text-white hover:bg-white/15 hover:text-white"
              onClick={() => setReloadTick((tick) => tick + 1)}
              aria-label="Actualizar panel empresarial"
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              Actualizar
            </Button>
          </div>
        </section>

        {loading && !data ? (
          <LoadingState
            title="Cargando resumen empresarial..."
            description="Consultando vacantes activas y postulaciones recientes de tu organización."
          />
        ) : error && !data ? (
          <ErrorState
            title="No pudimos cargar el panel empresarial"
            description={error}
            onRetry={() => setReloadTick((tick) => tick + 1)}
          />
        ) : data ? (
          <>
            {error && (
              <div
                role="alert"
                className="rounded-xl border border-destructive/30 bg-[#FDEEEE] px-4 py-3 text-sm text-destructive"
              >
                {error}
              </div>
            )}

            <section aria-label="Indicadores clave" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {[
                { label: "Vacantes activas", value: data.stats.activeJobs, href: "/company-vacancies?status=OPEN" },
                { label: "Borradores", value: data.stats.draftJobs, href: "/company-vacancies?status=DRAFT" },
                { label: "Pausadas", value: data.stats.pausedJobs, href: "/company-vacancies?status=PAUSED" },
                { label: "Recibidas", value: data.stats.newCandidates, href: "/company-applicants?status=PENDING" },
                { label: "En revisión", value: data.stats.reviewing, href: "/company-applicants?status=REVIEWING" },
              ].map((kpi) => (
                <Card key={kpi.label} className="rounded-2xl border-[#DCE9EB] shadow-none">
                  <CardContent className="grid gap-1.5 p-4">
                    <p className="text-xs font-medium text-uam-muted">{kpi.label}</p>
                    <p className="text-2xl font-bold text-[#073F4B] tabular-nums">{kpi.value}</p>
                    <Link
                      href={kpi.href}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                    >
                      Ver detalle <ArrowRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  </CardContent>
                </Card>
              ))}
            </section>

            <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <section className="company-panel grid gap-4" aria-labelledby="recent-candidates-heading">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 id="recent-candidates-heading" className="text-lg font-bold text-[#073F4B]">
                      Candidatos recientes
                    </h2>
                    <p className="text-xs text-uam-muted">
                      Mostrando {data.recentCandidates.length} de {data.candidatesPagination.total} postulaciones activas.
                    </p>
                  </div>
                  <Button asChild variant="outline" size="sm">
                    <Link href="/company-applicants">
                      Ver todos <ArrowRight className="size-4" aria-hidden="true" />
                    </Link>
                  </Button>
                </div>

                <div
                  role="group"
                  aria-label="Filtrar candidatos por estado"
                  className="flex flex-wrap gap-2"
                >
                  {CANDIDATE_FILTERS.map((filter) => {
                    const active = candidateStatus === filter.value;
                    return (
                      <Button
                        key={filter.label}
                        type="button"
                        size="sm"
                        variant={active ? "primary" : "outline"}
                        aria-pressed={active}
                        onClick={() => handleFilterChange(filter.value)}
                      >
                        {filter.label}
                      </Button>
                    );
                  })}
                </div>

                {loading ? (
                  <LoadingState title="Actualizando candidatos..." />
                ) : data.recentCandidates.length === 0 ? (
                  <EmptyState
                    title="Sin postulaciones para este filtro"
                    description="Cuando estudiantes o egresados UAM se postulen a tus vacantes activas, aparecerán aquí."
                    action={
                      <Button asChild variant="secondary" size="sm">
                        <Link href="/company-vacancies">Gestionar vacantes</Link>
                      </Button>
                    }
                  />
                ) : (
                  <ul className="divide-y divide-[#DCE9EB]">
                    {data.recentCandidates.map((candidate) => {
                      const statusMeta = APPLICATION_STATUS_META[candidate.status];
                      const detailHref = candidate.jobId
                        ? `/company-vacancies/${encodeURIComponent(candidate.jobId)}/applicants/${encodeURIComponent(candidate.applicationId)}`
                        : "/company-applicants";
                      return (
                        <li
                          key={candidate.applicationId}
                          className="flex flex-wrap items-center justify-between gap-3 py-3"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-semibold text-[#142E38]">{candidate.fullName}</p>
                              <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                            </div>
                            <p className="text-xs text-uam-muted">
                              {candidate.major} · {candidate.jobTitle}
                            </p>
                            <p className="text-xs text-uam-muted">
                              Postulado el {formatCompanyDate(candidate.appliedAt)}
                            </p>
                          </div>
                          <Button asChild variant="secondary" size="sm">
                            <Link href={detailHref}>Evaluar</Link>
                          </Button>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {data.candidatesPagination.totalPages > 1 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DCE9EB] pt-3">
                    <p className="text-xs text-uam-muted">
                      Página {data.candidatesPagination.page} de {data.candidatesPagination.totalPages}
                    </p>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={candidatesPage <= 1 || loading}
                        onClick={() => setCandidatesPage((page) => Math.max(1, page - 1))}
                      >
                        Anterior
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={
                          candidatesPage >= data.candidatesPagination.totalPages || loading
                        }
                        onClick={() =>
                          setCandidatesPage((page) =>
                            Math.min(data.candidatesPagination.totalPages, page + 1),
                          )
                        }
                      >
                        Siguiente
                      </Button>
                    </div>
                  </div>
                )}
              </section>

              <div className="grid min-w-0 content-start gap-5">
                <CompanyDashboardActivity refresh={reloadTick} />
                <aside className="company-panel grid content-start gap-3" aria-label="Accesos rápidos empresariales">
                  <h2 className="text-base font-bold text-[#073F4B]">Accesos directos</h2>
                  {[
                    {
                      href: "/company-vacancies",
                      title: "Mis vacantes y pasantías",
                      desc: "Crea borradores, envía a revisión y controla cupos.",
                      icon: Briefcase,
                    },
                    {
                      href: "/company-applicants",
                      title: "Evaluación de candidatos",
                      desc: "Revisa perfiles, CV privados e historial auditable.",
                      icon: Users,
                    },
                    {
                      href: "/company-profile",
                      title: "Perfil y galería pública",
                      desc: "Actualiza logo, descripción y fotos institucionales.",
                      icon: Building2,
                    },
                    {
                      href: "/company-reports",
                      title: "Reportes y Excel",
                      desc: "Consulta métricas y descarga el reporte en XLSX.",
                      icon: BarChart3,
                    },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className="flex items-start gap-3 rounded-xl border border-[#DCE9EB] p-3 transition-colors hover:border-primary/40 hover:bg-[#F0FAFB]"
                      >
                        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#E7F6F6] text-primary">
                          <Icon className="size-4" aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <strong className="block text-sm font-semibold text-[#142E38]">
                            {item.title}
                          </strong>
                          <span className="block text-xs text-uam-muted">{item.desc}</span>
                        </span>
                      </Link>
                    );
                  })}
                </aside>
              </div>
            </div>
          </>
        ) : null}
      </div>
    </CompanyLayout>
  );
}
