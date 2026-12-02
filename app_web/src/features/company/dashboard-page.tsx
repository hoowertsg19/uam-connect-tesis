"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Briefcase,
  Building2,
  CircleCheck,
  Clock3,
  FileText,
  Inbox,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Users,
} from "lucide-react";

import { DashboardBanner } from "@/components/layout/dashboard-banner";
import styles from "@/components/layout/dashboards.module.css";
import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { normalizeApiError } from "@/lib/api";
import type { CompanyDashboardCandidate, CompanyDashboardData } from "@/types/company";

import { CompanyDashboardActivity } from "./dashboard-activity";
import { getCompanyDashboard, type DashboardCandidateFilter } from "./company-api";
import { getCompanyReports, type CompanyReportsData } from "./reports-api";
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
  const [report, setReport] = useState<CompanyReportsData["summary"] | null>(null);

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

  useEffect(() => {
    const snapshot = guard.capture();
    if (!snapshot) return;
    const controller = new AbortController();
    void getCompanyReports(1, controller.signal).then((result) => {
      if (guard.isActive(snapshot) && !controller.signal.aborted) setReport(result.summary ?? null);
    }, () => {
      if (guard.isActive(snapshot) && !controller.signal.aborted) setReport(null);
    });
    return () => controller.abort();
  }, [guard, reloadTick]);

  const handleFilterChange = (next: DashboardCandidateFilter) => {
    setCandidateStatus(next);
    setCandidatesPage(1);
  };

  return (
      <div className={styles.dashboard}>
        <DashboardBanner portal="company">
          <h1 id="dashboard-greeting">{data?.companyName ? `Hola, ${data.companyName}` : "Panel de reclutamiento"}</h1>
          <p>Administra tus vacantes y evalúa las postulaciones de estudiantes y egresados UAM en un solo lugar.</p>
          <div className={styles.bannerActions}>
            <Button asChild variant="outline" size="lg" className="bg-white text-[#073F4B]">
              <Link href="/company-vacancies/new"><Plus aria-hidden="true" />Nueva vacante</Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="border-white/80 bg-transparent text-white hover:bg-white/15 hover:text-white">
              <Link href="/company-applicants"><Users aria-hidden="true" />Ver candidatos</Link>
            </Button>
            {data?.employmentEnabled && <Button asChild variant="outline" className="border-white/80 bg-transparent text-white hover:bg-white/15 hover:text-white">
              <Link href="/company-internships">Mis pasantes</Link>
            </Button>}
          </div>
        </DashboardBanner>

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

            <CompanyMetrics stats={data.stats} report={report} />

            <div className={`${styles.stack} ${styles.companyColumns}`} data-dashboard-enter="2">
              <section className={styles.panel} aria-labelledby="recent-candidates-heading">
                <div className={styles.sectionHeading}>
                  <div>
                    <h2 id="recent-candidates-heading">Candidatos recientes</h2>
                    <p className={styles.muted}>Últimas postulaciones recibidas en tus vacantes.</p>
                  </div>
                  <span className="flex items-center gap-2">
                    <Link href="/company-applicants" className={styles.textLink}>Ver todos <ArrowRight aria-hidden="true" /></Link>
                    <Button type="button" variant="ghost" size="icon" aria-label="Actualizar panel empresarial"
                      title="Actualizar panel" onClick={() => setReloadTick((tick) => tick + 1)}>
                      <RefreshCw aria-hidden="true" />
                    </Button>
                  </span>
                </div>

                <div
                  role="group"
                  aria-label="Filtrar candidatos por estado"
                  className="flex flex-wrap gap-1.5"
                >
                  {CANDIDATE_FILTERS.map((filter) => {
                    const active = candidateStatus === filter.value;
                    return (
                      <Button
                        key={filter.label}
                        type="button"
                        size="sm"
                        variant={active ? "primary" : "outline"}
                        className="min-h-9 rounded-lg px-2 text-xs"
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
                  <div className={`${styles.smallEmpty} ${styles.tableEmpty}`} role="status">
                    <Inbox size={24} aria-hidden="true" />
                    <h3>{candidateStatus ? "Sin postulaciones para este filtro" : "Aún no hay postulaciones"}</h3>
                    <p className={styles.muted}>Aquí podrás evaluar a quienes se postulen a tus vacantes.</p>
                    <Link className={styles.textLink} href="/company-vacancies">Gestionar vacantes <ArrowRight aria-hidden="true" /></Link>
                  </div>
                ) : (
                  <CandidatesTable candidates={data.recentCandidates} />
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

              <div className={styles.stack}>
                <CompanyDashboardActivity refresh={reloadTick} />
                <Shortcuts />
              </div>
            </div>
          </>
        ) : null}
      </div>
  );
}

function CompanyMetrics({ stats, report }: { stats: CompanyDashboardData["stats"]; report: CompanyReportsData["summary"] | null }) {
  const statuses = report?.applicationsByStatus;
  const accepted = statuses?.ACCEPTED ?? 0;
  const answered = accepted + (statuses?.REJECTED ?? 0);
  const total = answered + (statuses?.PENDING ?? 0) + (statuses?.REVIEWING ?? 0);
  const responseRate = total ? `${Math.round(answered * 100 / total)} %` : "—";
  const metrics = [
    { label: "Vacantes activas", value: stats.activeJobs, href: "/company-vacancies?status=OPEN", icon: Briefcase, note: `${stats.draftJobs} borradores · ${stats.pausedJobs} pausadas` },
    { label: "Recibidas", value: stats.newCandidates, href: "/company-applicants?status=PENDING", icon: Users, note: "Pendientes de revisión" },
    { label: "En revisión", value: stats.reviewing, href: "/company-applicants?status=REVIEWING", icon: Clock3, note: "En evaluación" },
    { label: "Seleccionadas", value: statuses ? accepted : "—", href: "/company-applicants?status=ACCEPTED", icon: CircleCheck, note: "Con decisión favorable" },
    { label: "Tasa de respuesta", value: responseRate, href: "/company-reports", icon: BarChart3, note: "Con decisión final" },
  ];
  return <section aria-label="Indicadores clave" className={`${styles.metrics} ${styles.companyMetrics}`} data-dashboard-enter="1">
    {metrics.map(({ label, value, href, icon: Icon, note }) => <Link key={label} href={href}
      className={`${styles.panel} ${styles.metric} ${styles.metricLink}`}>
      <span className={styles.iconTile}><Icon aria-hidden="true" /></span>
      <h2>{label}</h2>
      <strong>{value}</strong>
      <span className={styles.metricNote}>{note}</span>
    </Link>)}
  </section>;
}

function CandidatesTable({ candidates }: { candidates: CompanyDashboardCandidate[] }) {
  return <table className={styles.candidateTable} aria-label="Postulaciones recientes">
    <thead><tr>
      <th scope="col">Candidato</th><th scope="col">Carrera</th><th scope="col">Estado</th><th scope="col">Fecha</th>
      <th scope="col" aria-label="Acciones"><span className={styles.actionLabel}>Acciones</span><span className={styles.compactAction}>Ver</span></th>
    </tr></thead>
    <tbody>{candidates.map((candidate) => {
      const status = APPLICATION_STATUS_META[candidate.status];
      const detailHref = candidate.jobId
        ? `/company-vacancies/${encodeURIComponent(candidate.jobId)}/applicants/${encodeURIComponent(candidate.applicationId)}`
        : "/company-applicants";
      const initials = candidate.fullName.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join("").toLocaleUpperCase("es");
      const date = formatCompanyDate(candidate.appliedAt);
      return <tr key={candidate.applicationId}>
        <td><div className={styles.candidateName}>
          <span className={styles.iconTile} aria-hidden="true">{initials || "U"}</span>
          <div>
            {candidate.fullName}
            <small>{candidate.jobTitle}</small>
            <small className={styles.compactMeta}>{candidate.major} · {date}</small>
          </div>
        </div></td>
        <td>{candidate.major}</td>
        <td><Badge className="whitespace-normal" variant={status.variant}>{status.label}</Badge></td>
        <td>{date}</td>
        <td><Button asChild variant="outline" size="sm" className={styles.candidateAction}>
          <Link href={detailHref} aria-label={`Evaluar a ${candidate.fullName}`} title="Evaluar postulación"><MoreHorizontal aria-hidden="true" /></Link>
        </Button></td>
      </tr>;
    })}</tbody>
  </table>;
}

function Shortcuts() {
  const shortcuts = [
    { href: "/company-reports", title: "Crear reporte", detail: "Consulta y descarga tus métricas.", icon: FileText },
    { href: "/company-applicants", title: "Buscar candidatos", detail: "Explora y filtra postulaciones.", icon: Users },
    { href: "/company-profile", title: "Editar perfil empresarial", detail: "Actualiza los datos de tu empresa.", icon: Building2 },
  ];
  return <aside className={styles.panel} aria-labelledby="company-shortcuts">
    <h2 id="company-shortcuts">Accesos directos</h2>
    <div className={styles.shortcutGrid}>
      {shortcuts.map(({ href, title, detail, icon: Icon }) => <Link key={href} href={href} className={styles.shortcut}>
        <Icon size={21} aria-hidden="true" />
        <strong>{title}</strong>
        <p>{detail}</p>
        <ArrowRight size={17} aria-hidden="true" />
      </Link>)}
    </div>
  </aside>;
}
