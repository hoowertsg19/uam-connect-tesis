"use client";

import { useCallback } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Building2 } from "lucide-react";
import { ParticipantContentLoading, ParticipantPageHeading } from "@/components/layout/participant-workspace";
import { Button } from "@/components/ui/button";
import { useSession } from "@/features/auth/context/session-provider";
import { Resource } from "./dashboard-panels";
import { vacancyPanel, vacancyWorkspace } from "./job-catalog";
import { dateLabel, getJobDetail, jobsHref, modalityLabels, parseJobQuery, typeLabels, type ParticipantJob } from "./job-catalog-api";
import { companyHref } from "./company-profile-api";
import { CompareJobButton, ComparisonSelection, comparisonHref } from "./job-comparison-state";
import { ApplicationCoach } from "./application-coach";
import { JobApplication } from "./job-application";
import { JobSavedButton } from "./job-saved-button";
import { useDashboardResource } from "./use-dashboard-resource";
import { cn } from "@/lib/utils";
import { parseComparisonIds } from "@/lib/legacy-navigation";

export function JobDetail({ id }: { id: string }) {
  const { user, sessionEpoch } = useSession();
  const search = useSearchParams();
  const { params } = parseJobQuery(search);
  const context = new URLSearchParams(params);
  const fromCompare = search.get("from") === "compare";
  const companyId = search.get("company");
  const comparisonQuery = new URLSearchParams(params);
  if (fromCompare) {
    context.set("from", "compare");
    const ids = parseComparisonIds(search.getAll("ids").length === 1 ? search.get("ids") : null, 2);
    if (ids.length) {
      context.set("ids", ids.join(","));
      comparisonQuery.set("ids", ids.join(","));
    }
  }
  for (const key of ["job", "companyPage"]) {
    const value = search.get(key);
    if (value && /^[a-zA-Z0-9_-]{1,100}$/.test(value)) context.set(key, value);
  }
  const fromCompany = companyId && /^[a-zA-Z0-9_-]{1,100}$/.test(companyId);
  const backHref = fromCompany ? companyHref(companyId, context) : fromCompare ? comparisonHref(comparisonQuery.toString()) : jobsHref(params);
  const companyContext = new URLSearchParams(context);
  companyContext.delete("companyPage");
  companyContext.set("job", id);
  return (
    <div className={vacancyWorkspace}>
      <DetailContent key={`${user?.id}:${sessionEpoch}:${id}`} id={id} context={companyContext} />
      <ComparisonSelection query={params.toString()} />
      <Button asChild variant="secondary" size="sm" className="justify-self-start whitespace-normal sm:whitespace-normal">
        <Link href={backHref}><ArrowLeft aria-hidden="true" /> {fromCompany ? "Volver a la empresa" : fromCompare ? "Volver a la comparación" : "Volver al catálogo"}</Link>
      </Button>
    </div>
  );
}

function DetailContent({ id, context }: { id: string; context: URLSearchParams }) {
  const load = useCallback((signal: AbortSignal) => getJobDetail(id, signal), [id]);
  const resource = useDashboardResource(load);
  return <>
    {(resource.error || !resource.data) && <ParticipantPageHeading section="jobs" title="Detalle de vacante" pending={!resource.error} />}
    <Resource {...resource} title="el detalle de la vacante" pending={<ParticipantContentLoading title="Cargando el detalle de la vacante" />}>
      {(job) => <VacancyArticle job={job} context={context} refreshing={resource.loading} reload={() => void resource.reload()} />}
    </Resource>
  </>;
}

function VacancyArticle({ job, context, refreshing, reload }: { job: ParticipantJob; context: URLSearchParams; refreshing: boolean; reload: () => void }) {
  const company = [job.companyProfile?.companyName, job.location || job.companyProfile?.location].filter(Boolean).join(" · ");
  const facts = [
    ["Modalidad", job.modality && modalityLabels[job.modality]],
    ["Tipo de oportunidad", job.opportunityType && typeLabels[job.opportunityType]],
    ["Ubicación", job.location || job.companyProfile?.location],
    ["Sector", job.sector],
    ["Horario", job.schedule],
    ["Carreras", job.targetCareers?.join(", ")],
    ["Publicación", dateLabel(job.publishedAt ?? job.createdAt)],
    ["Fecha de cierre", dateLabel(job.applicationDeadline)],
    ["Vacantes disponibles", job.capacity?.availableSlots],
    ["Remuneración", job.offersSalary ? job.salaryRange : null],
  ].filter(([, value]) => value != null && value !== "");
  return <>
    <ParticipantPageHeading section="jobs" title={job.title} description={company || undefined}
      actions={job.opportunityType && <span className="campus-status">{typeLabels[job.opportunityType]}</span>} />
    <div className="grid min-w-0 items-start gap-4 @3xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <article className={cn(vacancyPanel, "grid gap-5")}>
        {job.description && <VacancySection title="Descripción" description={job.description} />}
        {job.requirements && <VacancySection title="Requisitos" description={job.requirements} />}
        {job.benefitsConditions && <VacancySection title="Beneficios y condiciones" description={job.benefitsConditions} />}
        {facts.length > 0 && <section className="grid gap-3">
          <h2 className="text-lg font-semibold">Información de la oportunidad</h2>
          <dl className="campus-facts">
            {facts.map(([label, value]) => <div key={label}><dt className="font-medium">{label}</dt><dd className="text-uam-muted">{value}</dd></div>)}
          </dl>
        </section>}
        {job.status === "OPEN" && (
          <ApplicationCoach key={job.jobVersionId} jobId={job.id} versionId={job.jobVersionId ?? null} />
        )}
      </article>
      <aside className={cn(vacancyPanel, "campus-detail-actions grid justify-items-start gap-3")} aria-labelledby="vacancy-status">
        <h2 id="vacancy-status" className="font-semibold">Da tu siguiente paso</h2>
        <p className={cn("campus-status", job.status !== "OPEN" && "campus-status--muted")} data-status={job.status}>
          {job.status === "OPEN" ? "Publicada" : "No disponible"}
        </p>
        <JobApplication job={job} refreshing={refreshing} onVersionChanged={reload} />
        <JobSavedButton id={job.id} title={job.title} saved={job.saved} />
        <CompareJobButton job={job} />
        {job.companyProfile?.id && <Button asChild variant="secondary" size="sm" className="sm:whitespace-normal">
          <Link prefetch={false} href={companyHref(job.companyProfile.id, context)}><Building2 aria-hidden="true" /> Ver perfil público de empresa</Link>
        </Button>}
      </aside>
    </div>
  </>;
}

function VacancySection({ title, description }: { title: string; description: string }) {
  return <section className="campus-vacancy-section grid gap-2">
    <h2 className="text-lg font-semibold">{title}</h2>
    <p className="whitespace-pre-line text-sm text-uam-muted">{description}</p>
  </section>;
}
