"use client";

import { useCallback, useMemo } from "react";
import { useSession } from "@/features/auth/context/session-provider";
import { parseComparisonIds } from "@/lib/legacy-navigation";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ParticipantLayout } from "@/components/layout/participant-layout";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { Resource } from "./dashboard-panels";
import { vacancyDestinations, vacancyPanel, vacancyWorkspace, VacanciesBanner } from "./job-catalog";
import { dateLabel, getJobDetail, jobHref, jobsHref, modalityLabels, parseJobQuery, typeLabels, type ParticipantJob } from "./job-catalog-api";
import { ComparisonSelection, comparisonHref, comparisonLimit, useJobComparison, type ComparisonEntry } from "./job-comparison-state";
import { companyHref } from "./company-profile-api";
import { useDashboardResource } from "./use-dashboard-resource";
import { cn } from "@/lib/utils";

const missing = "No especificado";
const rows: ReadonlyArray<readonly [string, (job: ParticipantJob) => string | null | undefined]> = [
  ["Empresa", (job) => job.companyProfile?.companyName],
  ["Ubicación", (job) => job.location || job.companyProfile?.location],
  ["Modalidad", (job) => job.modality && modalityLabels[job.modality]],
  ["Tipo", (job) => job.opportunityType && typeLabels[job.opportunityType]],
  ["Sector", (job) => job.sector],
  ["Remuneración", (job) => job.offersSalary ? job.salaryRange : job.offersSalary === false ? "Sin remuneración" : null],
  ["Horario", (job) => job.schedule],
  ["Cierre", (job) => dateLabel(job.applicationDeadline)],
  ["Requisitos", (job) => job.requirements],
  ["Beneficios y condiciones", (job) => job.benefitsConditions],
  ["Disponibilidad", (job) => job.capacity ? job.capacity.isAcceptingApplications ? "Recibe postulaciones" : "No recibe postulaciones" : null],
];

export function JobComparison() {
  const selection = useJobComparison();
  const search = useSearchParams();
  const { params } = parseJobQuery(search);
  const query = params.toString();
  const { user, sessionEpoch } = useSession();
  const rawIds = search.getAll("ids");
  const idsParam = rawIds.length === 1 ? rawIds[0] : null;
  const linkedEntries = useMemo(() => parseComparisonIds(idsParam, comparisonLimit).map((id) => ({ id, title: "" })), [idsParam]);
  const entries = rawIds.length ? linkedEntries : selection?.entries ?? [];
  return <ParticipantLayout destinations={vacancyDestinations} activeItem="jobs" section="Comparación">
    <div className={vacancyWorkspace}>
      <VacanciesBanner />
      <header className="grid gap-2">
        <p className="text-xs font-semibold uppercase text-primary">Vacantes / Comparación</p>
        <h1 className="text-2xl font-bold @3xl:text-3xl">{entries.length === 1 ? "Selecciona otra oportunidad" : "Compara tus oportunidades"}</h1>
        {entries.length === comparisonLimit && <p className="text-sm text-uam-muted">Revisa las condiciones y diferencias de las dos vacantes seleccionadas.</p>}
      </header>
      {entries.length === comparisonLimit ? <ComparisonData key={JSON.stringify([user?.id, sessionEpoch, ...entries.map(({ id }) => id)])} entries={entries} query={query} linked={rawIds.length > 0} />
        : <EmptyState title="Selecciona dos oportunidades" description="Agrega vacantes desde el catálogo o desde el detalle de una oportunidad." />}
      {rawIds.length ? (
        <Button asChild variant="secondary" size="sm" className="justify-self-start">
          <Link href={comparisonHref(query)}>Volver a mi selección</Link>
        </Button>
      ) : <ComparisonSelection query={query} showLink={false} />}
      <Button asChild variant="secondary" size="sm" className="justify-self-start sm:whitespace-normal">
        <Link href={jobsHref(params)}>Volver al catálogo</Link>
      </Button>
    </div>
  </ParticipantLayout>;
}

function ComparisonData({ entries, query, linked }: { entries: ComparisonEntry[]; query: string; linked: boolean }) {
  const load = useCallback((signal: AbortSignal) => Promise.all(entries.map(async ({ id }) => {
    try {
      return await getJobDetail(id, signal);
    } catch (error) {
      if (error instanceof ApiError && (error.status === 404 || error.status === 403)) return null;
      throw error;
    }
  })), [entries]);
  const resource = useDashboardResource(load);
  const links = new URLSearchParams(query);
  links.set("from", "compare");
  if (linked) links.set("ids", entries.map(({ id }) => id).join(","));
  return <Resource {...resource} title="la comparación">
    {(jobs) => <section aria-label="Atributos de las oportunidades" className={cn(vacancyPanel, "grid gap-4")}>
      <ol className="grid gap-2 @xl:grid-cols-2 @3xl:pl-[25%]">
        {entries.map((entry, index) => {
          const job = jobs[index];
          return <li key={entry.id} className="grid min-w-0 content-start justify-items-start gap-2 rounded-lg bg-secondary/50 p-3">
            <p className="text-xs font-semibold text-primary">Vacante {index + 1}</p>
            <h2 className="font-semibold">{job?.title ?? "Vacante no disponible"}</h2>
            {job ? <>
              {job.companyProfile?.id && <Link prefetch={false} className="text-sm text-primary underline" href={companyHref(job.companyProfile.id, links)}>{job.companyProfile.companyName}</Link>}
              <Button asChild size="sm" className="sm:whitespace-normal"><Link href={jobHref(job.id, links.toString())} aria-label={`Ver vacante: ${job.title}`}>Ver vacante</Link></Button>
            </> : null}
          </li>;
        })}
      </ol>
      <dl className="grid">
        {rows.map(([label, read]) => {
          const values = jobs.map((job) => job ? read(job)?.trim() || missing : "No disponible");
          const different = jobs.every(Boolean) && values.every((value) => value !== missing) && values[0] !== values[1];
          return <div key={label} className="grid gap-2 rounded-md px-3 py-3 odd:bg-secondary/45 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,3fr)]">
            <dt className="text-sm font-semibold">{label}{different && <span className="mt-1 block text-xs text-primary">Diferente</span>}</dt>
            <dd className="grid min-w-0 gap-2 text-sm text-uam-muted @xl:grid-cols-2">
              {entries.map((entry, index) => <div key={entry.id} className="min-w-0 whitespace-pre-line">
                <span className="text-xs font-semibold text-uam-ink">Vacante {index + 1}<span aria-hidden="true"> · </span></span>{values[index]}
              </div>)}
            </dd>
          </div>;
        })}
      </dl>
    </section>}
  </Resource>;
}
