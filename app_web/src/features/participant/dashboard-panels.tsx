"use client";

import { useCallback, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowRight, Bookmark, BriefcaseBusiness, Building2, ClipboardList, MapPin, Sparkles } from "lucide-react";
import Link from "next/link";

import styles from "@/components/layout/dashboards.module.css";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { NICARAGUA_DEPARTMENTS } from "@/features/auth/utils/validation";
import { useApiRequest } from "@/hooks/use-api-request";
import type { ApiError } from "@/lib/api";
import type { JobModality, OpportunityType } from "@/types/api";
import { getExploreJobs, updateProfilePreferences, type DashboardJob, type ParticipantProfile, type SavedDashboardJob } from "./dashboard-api";
import { useDashboardResource } from "./use-dashboard-resource";
import { applicationHref, applicationStatuses, applicationTitle, type ParticipantApplication } from "./applications-api";
import { companyHref } from "./company-profile-api";
import { jobHref } from "./job-catalog-api";
import { JobSavedButton } from "./job-saved-button";

const modalities: Record<JobModality, string> = { ON_SITE: "Presencial", HYBRID: "Híbrido", REMOTE: "Remoto" };
const availabilityOptions = ["Inmediata", "En 2 semanas", "En 1 mes", "Flexible"];

export function Resource<T>({
  data,
  error,
  reload,
  title,
  pending,
  children,
}: {
  data: T | null;
  error: ApiError | null;
  reload: () => void;
  title: string;
  pending?: ReactNode;
  children: (data: T) => ReactNode;
}) {
  if (error) return <ErrorState title={`No se pudo cargar ${title}`} description={error.message} onRetry={reload} />;
  if (data === null) return pending ?? <LoadingState title={`Cargando ${title}`} rows={2} />;
  return children(data);
}

export function DashboardDialog({
  title, description, trigger, children,
}: {
  title: string;
  description?: string;
  trigger: ReactNode;
  children: ReactNode;
}) {
  return (
    <Dialog>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="campus-overlay wrap-anywhere">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className={description ? undefined : "sr-only"}>{description || title}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

function ExploreJob({ job }: { job: DashboardJob }) {
  const company = job.companyProfile;
  const employer = [company?.companyName, job.location || company?.location].filter(Boolean).join(" · ");
  const details = [modalities[job.modality], job.opportunityType === "INTERNSHIP" ? "Pasantía" : "Empleo", job.schedule].filter(Boolean).join(" · ");
  return (
    <li className="participant-job">
      <span className="participant-job__icon" aria-hidden="true"><Building2 /></span>
      <div className="participant-job__copy">
        <h3>{job.title}</h3>
        {employer && <p>{employer}</p>}
        <p className="participant-job__details">{details}</p>
      </div>
      <DashboardDialog
        title={job.title}
        description={[employer, details].filter(Boolean).join(" · ")}
        trigger={<Button variant="secondary" size="sm" className="participant-job__action" aria-label={`Ver vacante: ${job.title}`}>
          Ver vacante <ArrowRight aria-hidden="true" />
        </Button>}
      >
        <p className="text-sm whitespace-pre-line text-uam-muted">{job.description}</p>
        {job.requirements && <div><h3 className="font-semibold">Requisitos</h3><p className="text-sm whitespace-pre-line text-uam-muted">{job.requirements}</p></div>}
      </DashboardDialog>
    </li>
  );
}

export function ExplorePreview() {
  const [type, setType] = useState<OpportunityType | "">("");
  const load = useCallback((signal: AbortSignal) => getExploreJobs(signal, type), [type]);

  return (
    <div className="grid gap-4">
      <label className="grid gap-2 text-sm">
        Tipo de oportunidad
        <select className="participant-select" value={type} onChange={(event) => setType(event.target.value as typeof type)}>
          <option value="">Todas</option>
          <option value="VACANCY">Empleo</option>
          <option value="INTERNSHIP">Pasantía</option>
        </select>
      </label>
      <ExploreResults key={type} load={load} />
    </div>
  );
}

function ExploreResults({ load }: { load: (signal: AbortSignal) => ReturnType<typeof getExploreJobs> }) {
  const preview = useDashboardResource(load);
  return (
    <Resource {...preview} title="las vacantes">
      {({ jobs, pagination }) => <>
        {pagination.total > jobs.length && <p className="text-xs text-uam-muted">Vista inicial de {jobs.length} de {pagination.total} oportunidades.</p>}
        {jobs.length
          ? <ul className="participant-jobs">{jobs.map((job) => <ExploreJob key={job.id} job={job} />)}</ul>
          : <EmptyState title="No hay vacantes para este filtro" description="Cambia el tipo de oportunidad para ver otros resultados." />}
      </>}
    </Resource>
  );
}

export function RecommendedJobs({ jobs, savedChanges, onSaved }: {
  jobs: DashboardJob[];
  savedChanges: Record<string, { after: boolean }>;
  onSaved: (job: DashboardJob, saved: boolean) => void;
}) {
  const [page, setPage] = useState(0);
  const count = Math.ceil(jobs.length / 2);
  const current = Math.min(page, count - 1);
  return <>
    <ul className={styles.opportunityGrid} key={current}>
      {jobs.slice(current * 2, current * 2 + 2).map((job) => {
        const employer = job.companyProfile;
        const location = job.location || employer?.location;
        const href = jobHref(job.id, "view=recommended");
        const canApply = job.capacity?.isAcceptingApplications && !job.hasApplied;
        return <li key={job.id} className={`${styles.panel} ${styles.opportunityCard}`}>
          <div className={styles.jobTop}>
            <JobMonogram company={employer?.companyName} />
            <div>
              <h3>{job.title}</h3>
              {employer && (employer.id
                ? <Link className={`${styles.muted} hover:underline`} href={companyHref(employer.id, new URLSearchParams({ view: "recommended" }))}>{employer.companyName}</Link>
                : <p className={styles.muted}>{employer.companyName}</p>)}
            </div>
          </div>
          <div className={styles.jobMeta}>
            <span><BriefcaseBusiness aria-hidden="true" />{job.opportunityType === "INTERNSHIP" ? "Pasantía" : "Empleo"}{job.modality ? ` · ${modalities[job.modality]}` : ""}</span>
            {location && <span><MapPin aria-hidden="true" />{location}</span>}
          </div>
          {Boolean(job.matchedSkills?.length) && <ul className={styles.jobTags} aria-label="Habilidades en común">
            {job.matchedSkills?.slice(0, 4).map((skill) => <li key={skill}>{skill}</li>)}
          </ul>}
          {job.description && <p className={`${styles.muted} line-clamp-2`}>{job.description}</p>}
          {job.matchReasons?.[0] && <p className="flex items-start gap-1.5 text-xs text-primary">
            <Sparkles aria-hidden="true" className="size-3.5 shrink-0" />{job.matchReasons[0]}
          </p>}
          <div className={styles.jobActions}>
            <JobSavedButton id={job.id} title={job.title} dashboard
              saved={savedChanges[job.id]?.after ?? Boolean(job.saved)} onSaved={(value) => onSaved(job, value)} />
            <Button asChild size="sm">
              <Link href={canApply ? `${href}#vacancy-status` : href}
                aria-label={`${canApply ? "Postularme a" : "Ver vacante:"} ${job.title}`}>
                {canApply ? "Postularme" : "Ver vacante"} <ArrowRight aria-hidden="true" data-icon="inline-end" />
              </Link>
            </Button>
          </div>
        </li>;
      })}
    </ul>
    {count > 1 && <div className={styles.pageDots} role="group" aria-label="Páginas de recomendaciones">
      {Array.from({ length: count }, (_, index) => <button type="button" key={index} aria-pressed={current === index}
        aria-label={`Recomendaciones, página ${index + 1}`} onClick={() => setPage(index)} />)}
    </div>}
  </>;
}

function JobMonogram({ company }: { company?: string }) {
  return <span className={styles.iconTile} aria-hidden="true">
    {company?.trim() ? company.trim().charAt(0).toLocaleUpperCase("es") : <Building2 />}
  </span>;
}

export function SavedJobsPanel({ entries }: { entries: SavedDashboardJob[] }) {
  const jobs = entries.flatMap(({ job }) => job ? [job] : []).slice(0, 2);
  if (!jobs.length) return <p className={styles.muted}>Guarda una vacante para encontrarla aquí cuando quieras retomarla.</p>;
  return <ul className={styles.savedList}>
    {jobs.map((job) => <li key={job.id}>
      <JobMonogram company={job.companyProfile?.companyName} />
      <div><h3>{job.title}</h3>{job.companyProfile && <p className={styles.muted}>{job.companyProfile.companyName}</p>}</div>
      {job.location && <span className={styles.jobMeta}><MapPin aria-hidden="true" />{job.location}</span>}
      <Link href={jobHref(job.id, "view=saved")} className={styles.textLink} aria-label={`Ver vacante guardada: ${job.title}`}>
        Ver vacante <ArrowRight aria-hidden="true" />
      </Link>
    </li>)}
  </ul>;
}

const activityDate = new Intl.DateTimeFormat("es-NI", { day: "numeric", month: "short", timeZone: "America/Managua" });

export function ApplicationPreview({ applications, saved }: { applications: ParticipantApplication[]; saved: SavedDashboardJob[] }) {
  const entries = [
    ...applications.map((item) => ({
      key: `application-${item.id}`, href: applicationHref(item.id), date: item.appliedAt,
      title: applicationTitle(item), detail: [applicationStatuses[item.status], item.job?.companyName].filter(Boolean).join(" · "), icon: ClipboardList,
    })),
    ...saved.flatMap(({ job, createdAt, id }) => job && createdAt ? [{
      key: `saved-${id}`, href: jobHref(job.id, "view=saved"), date: createdAt, title: "Vacante guardada",
      detail: [job.title, job.companyProfile?.companyName].filter(Boolean).join(" · "), icon: Bookmark,
    }] : []),
  ].sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0)).slice(0, 3);
  if (!entries.length) return <p role="status" className={styles.muted}>Todavía no tienes postulaciones.</p>;
  return <ul className={styles.activity}>
    {entries.map(({ key, href, title, detail, date, icon: Icon }) => <li key={key}>
      <Link href={href}>
        <span className={styles.iconTile}><Icon aria-hidden="true" /></span>
        <span><strong>{title}</strong><small>{detail}</small></span>
        {Number.isFinite(Date.parse(date)) && <time dateTime={date}>{activityDate.format(new Date(date))}</time>}
      </Link>
    </li>)}
  </ul>;
}

export function ProfilePreferences({ profile, onSaved, expanded = false }: {
  profile: ParticipantProfile; onSaved: (profile: ParticipantProfile) => void; expanded?: boolean;
}) {
  const { execute, loading, error } = useApiRequest<ParticipantProfile>();
  const [saved, setSaved] = useState(false);
  const busy = useRef(false);
  const city = profile.preferredCity ?? "";
  const availability = profile.availability ?? "";

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    busy.current = true;
    const form = new FormData(event.currentTarget);
    setSaved(false);
    try {
      const result = await execute((signal) => updateProfilePreferences({
        preferredCity: String(form.get("city") ?? ""),
        availability: String(form.get("availability") ?? ""),
        ...(expanded ? {
          preferredTracks: form.getAll("track").map(String),
          preferredModalities: form.getAll("modality").map(String),
        } : {}),
      }, signal));
      if (result) {
        onSaved(result);
        setSaved(true);
      }
    } finally {
      busy.current = false;
    }
  }

  return (
    <form onSubmit={save} className="grid min-w-0 gap-4">
      <fieldset disabled={loading} className="grid min-w-0 gap-4">
      <legend className="sr-only">Preferencias profesionales</legend>
      {expanded && <>
        <PreferenceChoices name="track" label="Áreas de interés" selected={profile.preferredTracks}
          options={[["Tecnologia", "Tecnología"], ["Datos", "Datos"], ["Negocio", "Negocio"], ["Soft skills", "Habilidades interpersonales"]]} />
        <PreferenceChoices name="modality" label="Modalidades de interés" selected={profile.preferredModalities}
          options={[["Presencial", "Presencial"], ["Hibrido", "Híbrido"], ["Remoto", "Remoto"]]} />
      </>}
      <label className="grid gap-1 text-sm">
        Departamento
        <select name="city" aria-label="Departamento" className="participant-select" defaultValue={city}>
          <option value="">Sin especificar</option>
          {city && !NICARAGUA_DEPARTMENTS.some((option) => option === city) && <option>{city}</option>}
          {NICARAGUA_DEPARTMENTS.map((item) => <option key={item}>{item}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm">
        Disponibilidad
        <select name="availability" aria-label="Disponibilidad" className="participant-select" defaultValue={availability}>
          <option value="">Sin especificar</option>
          {availability && !availabilityOptions.includes(availability) && <option>{availability}</option>}
          {availabilityOptions.map((item) => <option key={item}>{item}</option>)}
        </select>
      </label>
      </fieldset>
      {error && <p role="alert" className="text-sm text-uam-error">{error.message} Puedes volver a guardar las opciones seleccionadas.</p>}
      {saved && <p role="status" className="text-sm text-uam-success">Preferencias guardadas.</p>}
      <Button type="submit" loading={loading} className="justify-self-start sm:whitespace-normal">Guardar preferencias</Button>
    </form>
  );
}

function PreferenceChoices({ name, label, selected = [], options }: {
  name: string; label: string; selected?: string[]; options: string[][];
}) {
  const labels = new Map(options.map(([value = "", text = ""]) => [value, text]));
  const values = [...new Set([...labels.keys(), ...selected])];
  return <fieldset className="grid min-w-0 gap-2">
    <legend className="mb-2 text-sm font-semibold">{label}</legend>
    {values.map((value) => <label key={value} className="flex min-h-10 items-center gap-3 text-sm">
      <input name={name} type="checkbox" value={value} defaultChecked={selected.includes(value)} className="size-4 shrink-0 accent-primary" />
      <span className="min-w-0 wrap-anywhere">{labels.get(value) || value}</span>
    </label>)}
  </fieldset>;
}
