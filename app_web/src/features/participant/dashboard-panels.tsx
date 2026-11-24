"use client";

import { useCallback, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Building2 } from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { NICARAGUA_DEPARTMENTS } from "@/features/auth/utils/validation";
import { useApiRequest } from "@/hooks/use-api-request";
import type { ApiError } from "@/lib/api";
import type { JobModality, OpportunityType } from "@/types/api";
import { getExploreJobs, getSavedJobs, updateProfilePreferences, type DashboardJob, type ParticipantProfile } from "./dashboard-api";
import { useDashboardResource } from "./use-dashboard-resource";
import { applicationHref, applicationStatuses, applicationTitle, type ParticipantApplication } from "./applications-api";
import { companyHref } from "./company-profile-api";

const modalities: Record<JobModality, string> = { ON_SITE: "Presencial", HYBRID: "Híbrido", REMOTE: "Remoto" };
const availabilityOptions = ["Inmediata", "En 2 semanas", "En 1 mes", "Flexible"];

export function Resource<T>({
  data,
  error,
  reload,
  title,
  children,
}: {
  data: T | null;
  error: ApiError | null;
  reload: () => void;
  title: string;
  children: (data: T) => ReactNode;
}) {
  if (error) return <ErrorState title={`No se pudo cargar ${title}`} description={error.message} onRetry={reload} />;
  if (data === null) return <LoadingState title={`Cargando ${title}`} rows={2} />;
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
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto [overflow-wrap:anywhere]">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className={description ? undefined : "sr-only"}>{description || title}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

export function JobDetails({ job, href, children }: { job: DashboardJob; href?: string; children?: ReactNode }) {
  const company = job.companyProfile;
  const employer = [company?.companyName, job.location || company?.location].filter(Boolean).join(" · ");
  const details = [modalities[job.modality], job.opportunityType === "INTERNSHIP" ? "Pasantía" : "Empleo", job.schedule].filter(Boolean).join(" · ");
  return (
    <li className="participant-job">
      <span className="participant-job__icon" aria-hidden="true"><Building2 /></span>
      {children && <p className="participant-job__type">{job.opportunityType === "INTERNSHIP" ? "Pasantía" : "Empleo"}</p>}
      <div className="participant-job__copy">
        <h3>{job.title}</h3>
        {employer && <p>{href && company?.id
          ? <Link prefetch={false} className="underline underline-offset-2" href={companyHref(company.id, new URLSearchParams({ view: "recommended" }))}>{employer}</Link>
          : employer}</p>}
        <p className="participant-job__details">{details}</p>
      </div>
      {href ? (
        <Button asChild variant="secondary" size="sm" className="participant-job__action">
          <Link href={href} aria-label={`Ver vacante: ${job.title}`}>Ver vacante <span aria-hidden="true">→</span></Link>
        </Button>
      ) : <DashboardDialog
        title={job.title}
        description={[employer, details].filter(Boolean).join(" · ")}
        trigger={<Button variant="secondary" size="sm" className="participant-job__action" aria-label={`Ver vacante: ${job.title}`}>Ver vacante <span aria-hidden="true">→</span></Button>}
      >
        <p className="text-sm whitespace-pre-line text-uam-muted">{job.description}</p>
        {job.requirements && <div><h3 className="font-semibold">Requisitos</h3><p className="text-sm whitespace-pre-line text-uam-muted">{job.requirements}</p></div>}
      </DashboardDialog>}
      {children}
    </li>
  );
}

export function JobList({ jobs, empty }: { jobs: DashboardJob[]; empty: string }) {
  return jobs.length
    ? <ul className="participant-jobs">{jobs.map((job) => <JobDetails key={job.id} job={job} />)}</ul>
    : <EmptyState title={empty} description="Aquí aparecerán las oportunidades disponibles para esta vista." />;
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
        <JobList jobs={jobs} empty="No hay vacantes para este filtro" />
      </>}
    </Resource>
  );
}

export function SavedPreview() {
  const saved = useDashboardResource(getSavedJobs);
  return (
    <Resource {...saved} title="las vacantes guardadas">
      {(entries) => {
        const jobs = entries.flatMap(({ job }) => job ? [job] : []);
        return <>
          {jobs.length > 3 && <p className="text-xs text-uam-muted">Tus 3 vacantes guardadas más recientes.</p>}
          <JobList jobs={jobs.slice(0, 3)} empty="Todavía no tienes vacantes guardadas" />
        </>;
      }}
    </Resource>
  );
}

export function ApplicationPreview({ applications }: { applications: ParticipantApplication[] }) {
  if (applications.length === 0) return <p role="status" className="text-sm text-uam-muted">Todavía no tienes postulaciones.</p>;
  return (
    <ul className="participant-activity">
      {applications.slice(0, 3).map((item) => (
        <li key={item.id}>
          <span aria-hidden="true" className={item.status === "REVIEWING" ? "participant-activity__review" : undefined} />
          <div>
            <p><Link className="underline underline-offset-4" href={applicationHref(item.id)}>{applicationTitle(item)}</Link></p>
            <small>{applicationStatuses[item.status]}</small>
          </div>
        </li>
      ))}
    </ul>
  );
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