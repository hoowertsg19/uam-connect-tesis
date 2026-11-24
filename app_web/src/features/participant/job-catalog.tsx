"use client";

import { useCallback, useRef, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Building2, Search, SlidersHorizontal } from "lucide-react";
import { ParticipantLayout } from "@/components/layout/participant-layout";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSession } from "@/features/auth/context/session-provider";
import { APPLICATIONS_PATH } from "./applications-api";
import { Resource } from "./dashboard-panels";
import { dateLabels, getJobPage, jobHref, jobsHref, jobViews, modalityLabels, parseJobQuery, sortLabels, typeLabels, JOBS_PATH, type JobPage, type JobView, type ParticipantJob } from "./job-catalog-api";
import { JobSavedButton } from "./job-saved-button";
import { CompareJobButton, ComparisonSelection } from "./job-comparison-state";
import { companyHref } from "./company-profile-api";
import { PROFILE_PATH } from "./student-profile-api";
import { useDashboardResource } from "./use-dashboard-resource";
import { cn } from "@/lib/utils";

const viewLabels = { explore: "Explorar", recommended: "Recomendadas", saved: "Guardadas" };
const headings = { explore: "Oportunidades que conectan contigo", recommended: "Recomendadas para ti", saved: "Tus vacantes guardadas" };
const emptyTitles = { explore: "No hay oportunidades para esta búsqueda", recommended: "Aún no hay oportunidades recomendadas", saved: "No hay oportunidades guardadas en esta vista" };
export const vacancyDestinations = { home: "/student-dashboard", jobs: JOBS_PATH, applications: APPLICATIONS_PATH, profile: PROFILE_PATH };
export const vacancyPanel = "rounded-xl border border-border bg-white p-4 sm:p-6";
export const vacancyWorkspace = "grid min-w-0 gap-5 px-4 pt-4 pb-6 @xl:gap-6 @xl:px-8 @xl:pt-8 @4xl:px-10";

export function VacanciesBanner() {
  return <div className="hidden rounded-xl border-s-4 border-primary bg-secondary px-6 py-4 text-uam-ink @3xl:block">
    <p className="text-xs font-semibold text-primary uppercase">Explora / Oportunidades</p>
    <p className="mt-1 font-semibold">Encuentra oportunidades que conectan contigo.</p>
  </div>;
}

export function JobCatalog() {
  const { user } = useSession();
  const search = useSearchParams();
  const { view, params, page } = parseJobQuery(search);
  const query = params.toString();
  return (
    <ParticipantLayout destinations={vacancyDestinations} activeItem="jobs" section="Vacantes">
      <div className={vacancyWorkspace}>
        <VacanciesBanner />
        <header className="grid gap-2">
          <p className="text-xs font-semibold uppercase text-primary">Encuentra tu oportunidad</p>
          <h1 className="text-2xl font-bold @3xl:text-3xl">{headings[view]}</h1>
        </header>
        <nav aria-label="Vistas de vacantes" className="flex flex-wrap gap-1.5">
          {jobViews.map((item) => (
            <Link key={item} href={jobsHref(new URLSearchParams(item === "explore" ? {} : { view: item }))}
              aria-current={item === view ? "page" : undefined}
              className={cn("inline-flex min-h-11 items-center rounded-lg px-2 py-2 text-xs font-medium hover:bg-secondary sm:px-4 sm:text-sm",
                item === view ? "bg-secondary text-primary" : "text-uam-muted")}>
              {viewLabels[item]}
            </Link>
          ))}
        </nav>
        <ComparisonSelection query={query} />
        <CatalogResults key={`${user?.id}:${query}`} view={view} query={query} page={page} />
      </div>
    </ParticipantLayout>
  );
}

function CatalogResults({ view, query, page }: { view: JobView; query: string; page: number }) {
  const router = useRouter();
  const load = useCallback((signal: AbortSignal) => getJobPage(query, signal), [query]);
  const resource = useDashboardResource(load);
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  const openWideFilters = useCallback((node: HTMLDetailsElement | null) => {
    if (node?.parentElement) node.open = node.parentElement.clientWidth >= 720;
  }, []);
  const params = new URLSearchParams(query);
  const canFilter = view !== "recommended";

  function pageLink(nextPage: number) {
    const next = new URLSearchParams(query);
    if (nextPage > 1) next.set("page", String(nextPage));
    else next.delete("page");
    return jobsHref(next);
  }

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const draft = new URLSearchParams(query);
    for (const [key, value] of new FormData(event.currentTarget)) {
      if (typeof value === "string") draft.set(key, value);
    }
    draft.delete("page");
    router.push(jobsHref(parseJobQuery(draft).params));
  }

  return <>
    {canFilter && <form onSubmit={apply} className={cn(vacancyPanel, "flex flex-wrap items-end gap-2")}>
      <label className="grid min-w-0 flex-1 basis-36 gap-1.5 text-sm font-medium">
        Buscar vacantes
        <span className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-uam-muted" aria-hidden="true" />
          <Input name="search" className="min-w-0 pl-9" defaultValue={params.get("search") ?? ""} maxLength={200} placeholder="Puesto o empresa" />
        </span>
      </label>
      <Button type="submit">Buscar</Button>
    </form>}
    <div className={cn("grid min-w-0 items-start gap-5", canFilter && "@3xl:grid-cols-[minmax(14rem,1fr)_minmax(0,3.7fr)]")}>
      {canFilter && <details className={vacancyPanel} ref={openWideFilters}>
        <summary className="cursor-pointer font-semibold">
          <SlidersHorizontal className="mr-1 inline size-4 align-middle" aria-hidden="true" /> Filtrar
        </summary>
        <form onSubmit={apply} className="mt-4 grid gap-3">
          <FilterSelect name="modality" label="Modalidad" params={params} options={Object.entries(modalityLabels)} blank="Todas" />
          <FilterSelect name="opportunityType" label="Tipo de oportunidad" params={params} options={Object.entries(typeLabels)} blank="Todos" />
          <TextFilter name="location" label="Ubicación" params={params} />
          <FilterSelect name="career" label="Carrera" params={params} options={optionsFor(resource.data?.filters?.careers, params.get("career"))} blank="Todas" />
          <FilterSelect name="sector" label="Sector" params={params} options={optionsFor(resource.data?.filters?.sectors, params.get("sector"))} blank="Todos" />
          <FilterSelect name="publishedWithinDays" label="Publicación" params={params} options={Object.entries(dateLabels).filter(([key]) => key !== "0")} blank={dateLabels["0"]} />
          <FilterSelect name="acceptingOnly" label="Disponibilidad" params={params} options={[["true", "Reciben postulaciones"], ["false", "Todas"]]} fallback={view === "saved" ? "false" : "true"} />
          <FilterSelect name="sort" label="Ordenar por" params={params} options={Object.entries(sortLabels).filter(([key]) => view === "saved" || key !== "saved")} fallback={view === "saved" ? "saved" : "recent"} />
          <Button type="submit" variant="secondary" className="whitespace-normal sm:whitespace-normal">Aplicar filtros</Button>
          <Link className="text-sm font-semibold text-primary underline-offset-4 hover:underline" href={jobsHref(new URLSearchParams(view === "saved" ? { view } : {}))}>Limpiar filtros</Link>
        </form>
      </details>}
      <section aria-labelledby="vacancy-results" aria-busy={resource.loading} className="grid min-w-0 gap-3">
        <h2 ref={resultsHeading} id="vacancy-results" tabIndex={-1} className="text-lg font-semibold">
          {resource.data && !resource.error ? `${resource.data.pagination.total} oportunidades` : "Resultados"}
        </h2>
        <Resource {...resource} title="las oportunidades">
          {(data) => <>
            {data.jobs.length > 0 ? <ul className="grid gap-3">
              {data.jobs.map((job) => <li key={job.id}>
                <VacancyCard job={job} query={query} recommended={view === "recommended"}
                  onSaved={(saved) => {
                    if (view !== "saved" || saved) return;
                    resultsHeading.current?.focus();
                    if (data.jobs.length === 1 && page > 1) router.replace(pageLink(page - 1));
                    else void resource.reload();
                  }} />
              </li>)}
            </ul> : <EmptyState title={data.pagination.total > 0 ? "Esta página no tiene resultados" : emptyTitles[view]}
              description={data.pagination.total > 0 ? "Vuelve a una página con resultados." : view === "recommended" ? "Explora las vacantes abiertas para conocer otras oportunidades." : "Puedes cambiar los filtros o explorar otras oportunidades."} />}
            <Pagination data={data} pageLink={pageLink} />
          </>}
        </Resource>
      </section>
    </div>
  </>;
}

function optionsFor(values: string[] = [], current: string | null) {
  return Array.from(new Set(current ? [current, ...values] : values), (value) => [value, value]);
}

function FilterSelect({ name, label, params, options, blank, fallback = "" }: {
  name: string; label: string; params: URLSearchParams; options: ReadonlyArray<ReadonlyArray<string>>; blank?: string; fallback?: string;
}) {
  return <label className="grid min-w-0 gap-1.5 text-sm font-medium">
    {label}
    <select name={name} className="participant-select min-w-0 max-w-full" defaultValue={params.get(name) ?? fallback}>
      {blank && <option value="">{blank}</option>}
      {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
    </select>
  </label>;
}

function TextFilter({ name, label, params }: { name: string; label: string; params: URLSearchParams }) {
  return <label className="grid min-w-0 gap-1.5 text-sm font-medium">
    {label}
    <Input name={name} defaultValue={params.get(name) ?? ""} maxLength={200} className="min-w-0" />
  </label>;
}

function Pagination({ data, pageLink }: { data: JobPage; pageLink: (page: number) => string }) {
  const { page, total, totalPages, limit } = data.pagination;
  if (total === 0) return null;
  const first = (page - 1) * limit + 1;
  return <nav aria-label="Paginación de vacantes" className="flex flex-wrap items-center justify-between gap-2 text-sm text-uam-muted">
    <p role="status">{data.jobs.length ? `Mostrando ${first}–${first + data.jobs.length - 1} de ${total}` : `${total} oportunidades`}</p>
    <div className="flex flex-wrap items-center gap-2">
      {page > 1 && <Button asChild variant="secondary" size="sm"><Link href={pageLink(Math.min(page - 1, totalPages))}>Página anterior</Link></Button>}
      {page < totalPages && <Button asChild size="sm"><Link href={pageLink(page + 1)}>Siguiente página</Link></Button>}
    </div>
  </nav>;
}

export function VacancyCard({ job, query, recommended, onSaved }: {
  job: ParticipantJob; query: string; recommended: boolean; onSaved?: (saved: boolean) => void;
}) {
  const employer = [job.companyProfile?.companyName, job.location || job.companyProfile?.location].filter(Boolean).join(" · ");
  const meta = [job.modality && modalityLabels[job.modality], job.opportunityType && typeLabels[job.opportunityType], job.schedule].filter(Boolean).join(" · ");
  const canOpen = !job.unavailable && job.status === "OPEN";
  const context = new URLSearchParams(query);
  const publicCompany = canOpen && job.companyProfile?.id && !context.has("company")
    ? companyHref(job.companyProfile.id, context) : null;
  return <article className={cn(vacancyPanel, "grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-3 @xl:grid-cols-[auto_minmax(0,1fr)_auto] @xl:gap-x-4")}>
    <span className="hidden rounded-lg bg-secondary p-3 text-primary @xl:inline-flex"><Building2 className="size-5" aria-hidden="true" /></span>
    <div className="grid min-w-0 gap-1.5">
      <h3 className="font-semibold">{job.title}</h3>
      {employer && <p className="text-sm text-uam-muted">{publicCompany
        ? <Link prefetch={false} href={publicCompany} className="text-primary underline underline-offset-2">{employer}</Link>
        : employer}</p>}
      {meta && <p className="text-xs text-uam-muted">{meta}</p>}
      {!canOpen && !job.unavailable && <p className="text-xs font-semibold text-uam-muted">Vacante no disponible</p>}
      {job.hasApplied && <p className="text-xs font-semibold text-primary">Ya postulaste a esta oportunidad</p>}
      {job.capacity?.isAcceptingApplications === false && !job.unavailable && <p className="text-xs font-semibold text-uam-muted">No recibe postulaciones</p>}
      {recommended && Boolean(job.matchReasons?.length) && (
        <ul aria-label="Motivos de compatibilidad" className="list-disc space-y-1 pl-4 text-xs text-primary">
          {job.matchReasons?.map((reason) => <li key={reason}>{reason}</li>)}
        </ul>
      )}
    </div>
    <div className="grid justify-items-end gap-2 @xl:col-start-3 @xl:row-start-1">
      {canOpen && (
        <Button asChild size="sm" className="hidden @xl:inline-flex">
          <Link href={jobHref(job.id, query)} aria-label={`Ver vacante: ${job.title}`}>Ver vacante</Link>
        </Button>
      )}
      {(job.saved || canOpen) &&
        <JobSavedButton id={job.id} title={job.title} saved={job.saved} icon onSaved={onSaved} />}
    </div>
    {canOpen && <Button asChild size="sm" className="col-span-full justify-self-stretch @xl:hidden">
      <Link href={jobHref(job.id, query)} aria-label={`Ver vacante: ${job.title}`}>Ver vacante</Link>
    </Button>}
    {canOpen && <div className="col-span-full"><CompareJobButton job={job} /></div>}
  </article>;
}
