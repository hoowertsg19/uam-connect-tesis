"use client";

import { useCallback, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Building2 } from "lucide-react";
import { ParticipantLayout } from "@/components/layout/participant-layout";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { useSession } from "@/features/auth/context/session-provider";
import { useApiRequest } from "@/hooks/use-api-request";
import { companyHref, getPublicCompany, publicImageUrl, updateCompanyFollow, type CompanySubscription, type PublicCompany } from "./company-profile-api";
import { Resource } from "./dashboard-panels";
import { VacancyCard, vacancyDestinations, vacancyPanel, vacancyWorkspace, VacanciesBanner } from "./job-catalog";
import { jobHref, jobsHref, parseJobQuery } from "./job-catalog-api";
import { comparisonHref, ComparisonSelection } from "./job-comparison-state";
import { useDashboardResource } from "./use-dashboard-resource";
import { cn } from "@/lib/utils";
import { parseComparisonIds } from "@/lib/legacy-navigation";

export function CompanyProfile({ id }: { id: string }) {
  const { user } = useSession();
  const search = useSearchParams();
  const { params } = parseJobQuery(search);
  const context = new URLSearchParams(params);
  const jobParam = search.get("job");
  const originJob = jobParam && /^[a-zA-Z0-9_-]{1,100}$/.test(jobParam) ? jobParam : null;
  const fromCompare = search.get("from") === "compare";
  const comparisonQuery = new URLSearchParams(params);
  if (fromCompare) {
    context.set("from", "compare");
    const ids = parseComparisonIds(search.getAll("ids").length === 1 ? search.get("ids") : null, 2);
    if (ids.length) {
      context.set("ids", ids.join(","));
      comparisonQuery.set("ids", ids.join(","));
    }
  }
  if (originJob) context.set("job", originJob);
  const rawPage = search.get("companyPage") ?? "";
  const page = /^\d{1,6}$/.test(rawPage) ? Math.max(1, Number(rawPage)) : 1;
  const detailContext = new URLSearchParams(comparisonQuery);
  if (fromCompare) detailContext.set("from", "compare");
  const back = originJob ? jobHref(originJob, detailContext.toString())
    : fromCompare ? comparisonHref(comparisonQuery.toString()) : jobsHref(params);

  return <ParticipantLayout destinations={vacancyDestinations} activeItem="jobs" section="Perfil público de empresa">
    <div className={vacancyWorkspace}>
      <VacanciesBanner />
      <CompanyData key={`${user?.id}:${id}:${page}`} id={id} page={page} context={context} />
      <ComparisonSelection query={params.toString()} />
      <Button asChild variant="secondary" size="sm" className="justify-self-start sm:whitespace-normal">
        <Link href={back}>{originJob ? "Volver a la vacante" : fromCompare ? "Volver a la comparación" : "Volver al catálogo"}</Link>
      </Button>
    </div>
  </ParticipantLayout>;
}

function CompanyData({ id, page, context }: { id: string; page: number; context: URLSearchParams }) {
  const load = useCallback((signal: AbortSignal) => getPublicCompany(id, `page=${page}&acceptingOnly=false`, signal), [id, page]);
  const resource = useDashboardResource(load);
  return <Resource {...resource} title="el perfil de la empresa">
    {(profile) => <CompanyContent profile={profile} context={context} />}
  </Resource>;
}

function CompanyContent({ profile, context }: { profile: PublicCompany; context: URLSearchParams }) {
  const { company, jobs, pagination, gallery } = profile;
  const logo = publicImageUrl(company.logoUrl);
  const jobContext = new URLSearchParams(context);
  jobContext.set("company", company.id);
  jobContext.set("companyPage", String(pagination.page));
  function pageHref(page: number) {
    const params = new URLSearchParams(context);
    params.set("companyPage", String(page));
    return companyHref(company.id, params);
  }
  return <>
    <header className="flex flex-wrap items-center gap-4">
      <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl bg-secondary text-primary">
        {logo ? <CompanyImage url={logo} className="size-full object-contain" /> : <Building2 className="size-7" aria-hidden="true" />}
      </div>
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase text-primary">Vacantes / Perfil público empresarial</p>
        <h1 className="text-2xl font-bold @3xl:text-3xl">{company.name}</h1>
      </div>
    </header>
    <div className="grid min-w-0 items-start gap-4 @3xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <section className={cn(vacancyPanel, "grid gap-3")} aria-labelledby="company-about">
        <h2 id="company-about" className="text-lg font-semibold">Sobre la empresa</h2>
        {company.sector && <p className="font-semibold">{company.sector}</p>}
        {company.description && <p className="whitespace-pre-line text-sm text-uam-muted">{company.description}</p>}
        {company.location && <p className="text-sm text-uam-muted">{company.location}</p>}
        {!company.sector && !company.location && !company.description && <p className="text-sm text-uam-muted">La empresa aún no ha publicado una descripción.</p>}
      </section>
      <CompanyFollow profile={profile} />
    </div>
    {gallery.some(({ url }) => publicImageUrl(url)) && <section className={cn(vacancyPanel, "grid gap-3")} aria-labelledby="company-gallery">
      <h2 id="company-gallery" className="text-lg font-semibold">Galería de la empresa</h2>
      <ul className="grid gap-3 @xl:grid-cols-2">
        {gallery.flatMap(({ id, url, caption }) => {
          const image = publicImageUrl(url);
          return image ? [<li key={id}><figure className="grid gap-1">
            <CompanyImage url={image} alt={caption ? "" : "Imagen pública de la empresa"} className="max-h-56 w-full rounded-lg object-contain" />
            {caption && <figcaption className="text-sm text-uam-muted">{caption}</figcaption>}
          </figure></li>] : [];
        })}
      </ul>
    </section>}
    <section className="grid min-w-0 gap-3" aria-labelledby="company-jobs">
      <h2 id="company-jobs" className="text-lg font-semibold">Oportunidades de esta empresa</h2>
      {jobs.length ? <ul className="grid gap-3">
        {jobs.map((job) => <li key={job.id}><VacancyCard job={job} query={jobContext.toString()} recommended={false} /></li>)}
      </ul> : <EmptyState title="No hay vacantes abiertas" description="Las oportunidades abiertas de esta empresa aparecerán aquí." />}
      {pagination.totalPages > 1 && <nav aria-label="Paginación de la empresa" className="flex flex-wrap items-center gap-2">
        <p className="text-sm text-uam-muted">Página {pagination.page} de {pagination.totalPages}</p>
        {pagination.page > 1 && <Button asChild variant="secondary" size="sm"><Link href={pageHref(pagination.page - 1)}>Página anterior</Link></Button>}
        {pagination.page < pagination.totalPages && <Button asChild size="sm"><Link href={pageHref(pagination.page + 1)}>Siguiente página</Link></Button>}
      </nav>}
    </section>
  </>;
}

function CompanyImage({ url, className, alt = "" }: { url: string; className: string; alt?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={alt} className={className} referrerPolicy="no-referrer" loading="lazy" />;
}

function CompanyFollow({ profile }: { profile: PublicCompany }) {
  const [subscription, setSubscription] = useState({ ...profile.subscription, followers: profile.metrics.followers });
  const { execute, loading, error } = useApiRequest<typeof subscription>();
  const pending = useRef(false);

  async function update(change: { following: boolean } | Pick<CompanySubscription, "notificationsEnabled">) {
    if (pending.current) return;
    pending.current = true;
    try {
      const result = await execute((signal) => updateCompanyFollow(profile.company.id, change, signal));
      if (result) setSubscription(result);
    } finally {
      pending.current = false;
    }
  }

  return <aside className={cn(vacancyPanel, "grid justify-items-start gap-3 bg-secondary")} aria-labelledby="company-follow">
    <h2 id="company-follow" className="text-lg font-semibold">Seguimiento</h2>
    <p role="status" className="text-sm text-uam-muted">{subscription.followers} seguidores · {profile.metrics.publishedVacancies} vacantes publicadas</p>
    <Button size="sm" variant={subscription.following ? "secondary" : "primary"} loading={loading} className="sm:whitespace-normal"
      onClick={() => void update({ following: !subscription.following })}>
      {subscription.following ? "Dejar de seguir" : "Seguir empresa"}
    </Button>
    {subscription.following && <label className="flex items-start gap-2 text-sm">
      <input type="checkbox" className="mt-1 size-4 shrink-0 accent-primary" checked={subscription.notificationsEnabled} disabled={loading}
        onChange={(event) => void update({ notificationsEnabled: event.currentTarget.checked })} />
      Avisos de nuevas vacantes
    </label>}
    {error && <p role="alert" className="text-sm text-destructive">{error.message}</p>}
  </aside>;
}
