"use client";

import { useCallback, useRef, useState } from "react";
import Link from "next/link";
import { Download, FileText } from "lucide-react";
import { ParticipantLayout } from "@/components/layout/participant-layout";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useSession } from "@/features/auth/context/session-provider";
import { useApiRequest } from "@/hooks/use-api-request";
import { normalizeApiError } from "@/lib/api";
import { tabSessionStore } from "@/lib/auth/tab-session-store";
import { cn } from "@/lib/utils";
import {
  APPLICATIONS_PATH, applicationHref, applicationStatuses, applicationTitle, downloadApplicationDocument,
  getApplicationHistory, getApplications, isUncertainApplicationError, withdrawApplication,
  type ApplicationDocument, type ApplicationEvent, type ParticipantApplication,
} from "./applications-api";
import { Resource } from "./dashboard-panels";
import { ReplaceApplicationCv } from "./replace-application-cv";
import { dateLabel, jobHref, JOBS_PATH } from "./job-catalog-api";
import { vacancyDestinations, vacancyPanel, vacancyWorkspace } from "./job-catalog";
import { useDashboardResource } from "./use-dashboard-resource";
import { ParticipantInternship } from "./internship";

const rowColumns = "@2xl:grid-cols-[minmax(0,2fr)_minmax(0,1.45fr)_minmax(0,1fr)_minmax(0,1.05fr)]";
const actionClass = "justify-self-start sm:whitespace-normal";
const statusDetails = {
  PENDING: "Pendiente de revisión por la empresa.",
  REVIEWING: "La empresa está revisando tu candidatura.",
  ACCEPTED: "La empresa aceptó tu candidatura.",
  REJECTED: "La empresa no seleccionó tu candidatura.",
  WITHDRAWN: "Retiraste esta candidatura de forma permanente.",
};

export function ParticipantApplications({ id }: { id?: string }) {
  const { user, sessionEpoch } = useSession();
  return <ParticipantLayout destinations={vacancyDestinations} activeItem="applications" section="Postulaciones">
    <div className={vacancyWorkspace}>
      <div className="hidden gap-1 rounded-xl border-l-4 @3xl:grid border-uam-brand bg-uam-deep-dark px-4 py-4 text-white @xl:px-6">
        <span className="text-xs font-semibold uppercase text-uam-tint">Tu espacio / Postulaciones</span>
        <p className="font-semibold @xl:text-xl">Cada paso de tu camino profesional importa.</p>
      </div>
      <ApplicationResource key={`${user?.id}:${sessionEpoch}:${id ?? "list"}`} id={id} />
    </div>
  </ParticipantLayout>;
}

function ApplicationResource({ id }: { id?: string }) {
  const list = useDashboardResource(getApplications);
  return <>
    <header className="grid min-w-0 gap-2 wrap-anywhere">
      <p className="text-xs font-semibold uppercase text-primary">Postulaciones / Mi actividad</p>
      <h1 className="text-2xl font-semibold @xl:text-[2rem]">{id ? "Tu postulación" : "Tu camino, paso a paso"}</h1>
      {!id && <p className="text-sm text-uam-muted">Consulta el estado de tus postulaciones y abre el seguimiento de cada vacante.</p>}
      <Button variant="secondary" size="sm" className={actionClass} loading={list.loading}
        onClick={() => void list.reload()}>{id ? "Actualizar seguimiento" : "Actualizar postulaciones"}</Button>
    </header>
    <section aria-busy={list.loading} aria-label={id ? "Seguimiento" : "Historial de postulaciones"} className="grid min-w-0 gap-4">
      <Resource {...list} title={id ? "la postulación" : "el historial de postulaciones"}>{(rows) => {
        if (!id) return <ApplicationsList rows={rows} />;
        const application = rows.find((row) => row.id === id);
        return application
          ? <ApplicationDetail application={application} />
          : <EmptyState title="Postulación no disponible" description="Vuelve a tu historial para consultar tus postulaciones." />;
      }}</Resource>
    </section>
    <Button asChild variant="secondary" className={actionClass}>
      <Link href={id ? APPLICATIONS_PATH : JOBS_PATH}>{id ? "Volver al historial" : "Explorar más oportunidades"}</Link>
    </Button>
  </>;
}

function ApplicationsList({ rows }: { rows: ParticipantApplication[] }) {
  if (!rows.length) return <EmptyState title="Todavía no tienes postulaciones" description="Tus postulaciones aparecerán aquí cuando te postules a una vacante." />;
  return <div className={cn(vacancyPanel, "grid gap-0")} aria-label="Postulaciones registradas">
    <div aria-hidden="true" className={cn("hidden gap-3 rounded-md bg-uam-canvas px-3 py-3 text-xs uppercase text-uam-muted @2xl:grid", rowColumns)}>
      <span>Vacante</span><span>Empresa</span><span>Estado</span><span>Fecha de envío</span>
    </div>
    <ul className="grid gap-3 @2xl:gap-0 @2xl:divide-y">
      {rows.map((row) => <li key={row.id} className={cn("grid min-w-0 gap-2 rounded-md bg-uam-canvas px-3 py-4 text-sm @2xl:items-baseline @2xl:gap-3 @2xl:rounded-none @2xl:bg-white", rowColumns)}>
        <Link href={applicationHref(row.id)} className="min-w-0 wrap-anywhere rounded-sm font-semibold text-primary underline decoration-primary/35 underline-offset-4 hover:decoration-primary focus-visible:ring-2 focus-visible:ring-primary">
          {applicationTitle(row)}
        </Link>
        <span className="min-w-0 wrap-anywhere text-uam-muted"><span className="@2xl:sr-only">Empresa · </span>{row.job?.companyName || "Sin información de empresa"}</span>
        <span className="text-primary"><span className="@2xl:sr-only">Estado · </span>{applicationStatuses[row.status]}</span>
        <span className="text-uam-muted"><span className="@2xl:sr-only">Envío · </span><ApplicationDate value={row.appliedAt} /></span>
      </li>)}
    </ul>
  </div>;
}

function ApplicationDate({ value }: { value?: string | null }) {
  const label = dateLabel(value);
  return label && value ? <time dateTime={value}>{label}</time> : <span>Fecha sin registrar</span>;
}

function ApplicationDetail({ application }: { application: ParticipantApplication }) {
  const [latest, setLatest] = useState<{
    source: ParticipantApplication;
    value: Pick<ParticipantApplication, "status" | "withdrawnAt" | "hasCv">;
  } | null>(null);
  const current = latest?.source === application ? { ...application, ...latest.value } : application;
  const loadHistory = useCallback((signal: AbortSignal) => getApplicationHistory(application.id, signal), [application]);
  const history = useDashboardResource(loadHistory);
  const heading = useRef<HTMLHeadingElement>(null);

  return <>
    <p className="min-w-0 wrap-anywhere text-sm text-uam-muted">
      {[applicationTitle(current), current.job?.companyName].filter(Boolean).join(" · ")}
    </p>
    <div className="grid min-w-0 items-start gap-4 @3xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <article className={cn(vacancyPanel, "grid gap-5")} aria-labelledby="application-status">
        <header className="grid gap-2">
          <h2 ref={heading} id="application-status" tabIndex={-1} className="text-xl font-semibold text-primary">{applicationStatuses[current.status]}</h2>
          <p className="text-sm text-uam-muted">{statusDetails[current.status]}</p>
          <p className="text-sm text-uam-muted">Fecha de envío · <ApplicationDate value={current.appliedAt} /></p>
          {current.withdrawnAt && <p className="text-sm text-uam-muted">Fecha de retiro · <ApplicationDate value={current.withdrawnAt} /></p>}
        </header>
        {current.internshipEnabled && <ParticipantInternship applicationId={current.id} />}
        <section className="grid gap-3" aria-busy={history.loading} aria-labelledby="application-timeline">
          <h3 id="application-timeline" className="font-semibold">Historial de cambios</h3>
          <Resource {...history} title="el historial de cambios">{({ events, jobVersion }) => <>
            {jobVersion && <p className="text-xs text-uam-muted">Versión de la vacante al postularte · {jobVersion.versionNumber}</p>}
            {events.length ? <ol className="grid gap-4 border-l-2 border-primary/20 pl-3">{events.map((event) => <TimelineEntry key={event.id} event={event} />)}</ol>
              : <p role="status" className="text-sm text-uam-muted">No hay cambios registrados para esta postulación.</p>}
          </>}</Resource>
        </section>
        {current.job?.status === "OPEN" && <Button asChild variant="secondary" size="sm" className={actionClass}>
          <Link href={jobHref(current.jobId)}>Ver vacante</Link>
        </Button>}
      </article>
      <aside className={cn(vacancyPanel, "grid gap-4")} aria-labelledby="application-cv">
        <div className="grid gap-2">
          <h2 id="application-cv" className="flex items-center gap-2 font-semibold"><FileText aria-hidden="true" className="size-4 shrink-0" /> CV privado</h2>
          <p className="text-sm text-uam-muted">Documentos vinculados a esta candidatura.</p>
        </div>
        {history.data?.documents.length ? <ul className="grid gap-2">
          {history.data.documents.map((document) => <li className="min-w-0" key={document.id}><PrivateDocument applicationId={current.id} document={document} /></li>)}
        </ul> : current.hasCv ? <PrivateDocument applicationId={current.id} />
          : <p className="text-sm text-uam-muted">Esta postulación no tiene un CV adjunto.</p>}
        <ReplaceApplicationCv application={current} refreshHistory={history.reload}
          onUpdate={(updated) => setLatest({ source: application, value: updated })}
          focusStatus={() => heading.current?.focus()} />
        <Withdraw application={current} onUpdate={(updated) => { setLatest({ source: application, value: { ...updated, hasCv: current.hasCv } }); void history.reload(); }} focusStatus={() => heading.current?.focus()} />
      </aside>
    </div>
  </>;
}

function TimelineEntry({ event }: { event: ApplicationEvent }) {
  const labels: Record<string, string> = {
    EV_APP_01: "Postulación enviada", EV_APP_02: "Estado actualizado",
    EV_APP_03: "Postulación retirada", EV_APP_04: "CV actualizado",
  };
  return <li className="grid min-w-0 gap-1 wrap-anywhere text-sm">
    <p className="font-semibold">{labels[event.eventType] || "Actualización de la postulación"}</p>
    <p className="text-xs text-uam-muted"><ApplicationDate value={event.createdAt} /></p>
    {event.toStatus && <p className="text-uam-muted">{event.fromStatus && event.fromStatus !== event.toStatus ? `${applicationStatuses[event.fromStatus]} → ` : ""}{applicationStatuses[event.toStatus]}</p>}
    {event.reason && <p className="whitespace-pre-wrap text-uam-muted">{event.reason}</p>}
  </li>;
}

function PrivateDocument({ applicationId, document }: { applicationId: string; document?: ApplicationDocument }) {
  const request = useApiRequest<true>();
  const busy = useRef(false);
  const name = document?.originalName;
  async function download() {
    if (busy.current) return;
    busy.current = true;
    try {
      await request.execute(async (signal) => {
        const file = await downloadApplicationDocument(applicationId, document?.id, signal);
        if (signal.aborted) return true;
        const url = URL.createObjectURL(file);
        const link = window.document.createElement("a");
        link.href = url;
        link.download = file.name;
        window.document.body.append(link);
        try {
          link.click();
        } finally {
          link.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
        return true;
      });
    } finally {
      busy.current = false;
    }
  }
  return <div className="grid min-w-0 gap-1">
    {name && <p className="wrap-anywhere text-sm text-uam-muted">{name}</p>}
    <Button variant="secondary" size="sm" loading={request.loading} className={actionClass} onClick={() => void download()}
      aria-label={name ? `Descargar CV: ${name}` : undefined}><Download aria-hidden="true" /> Descargar CV</Button>
    {request.error && <p role="alert" className="text-sm text-destructive">{request.error.message}</p>}
  </div>;
}

function Withdraw({ application, onUpdate, focusStatus }: {
  application: ParticipantApplication;
  onUpdate: (update: Pick<ParticipantApplication, "status" | "withdrawnAt">) => void;
  focusStatus: () => void;
}) {
  const request = useApiRequest<true>();
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [needsCheck, setNeedsCheck] = useState(false);
  const busy = useRef(false);
  const available = application.status === "PENDING";

  async function handle(checkOnly = false) {
    if (busy.current || !available) return;
    busy.current = true;
    setNotice("");
    const token = tabSessionStore.read();
    try {
      await request.execute(async (signal) => {
        const sameSession = () => !signal.aborted && token === tabSessionStore.read();
        if (!checkOnly) {
          try {
            const result = await withdrawApplication(application.id, signal);
            if (sameSession()) onUpdate(result);
            return true;
          } catch (cause) {
            if (!sameSession()) return true;
            const error = normalizeApiError(cause);
            if (!isUncertainApplicationError(error) && error.status !== 409 && error.status !== 404) throw error;
          }
        }
        setNeedsCheck(true);
        const rows = await getApplications(signal);
        if (!sameSession()) return true;
        const row = rows.find(({ id }) => id === application.id);
        if (!row) {
          setNotice("Esta postulación ya no está disponible para tu cuenta. Vuelve al historial.");
          return true;
        }
        setNeedsCheck(false);
        onUpdate(row);
        if (row.status === "PENDING") setNotice("La postulación todavía figura como enviada. Confirma nuevamente si deseas retirarla.");
        return true;
      });
    } finally {
      busy.current = false;
    }
  }

  return <Dialog open={open} onOpenChange={(value) => {
    if (busy.current) return;
    if (!value) { request.reset(); setNotice(""); }
    setOpen(value);
  }}>
    {available && <DialogTrigger asChild><Button variant="secondary" size="sm" className={actionClass}>Retirar postulación</Button></DialogTrigger>}
    <DialogContent className="max-h-[calc(100dvh-1rem)] gap-5 overflow-y-auto wrap-anywhere"
      showCloseButton={!request.loading} onCloseAutoFocus={(event) => { if (!available) { event.preventDefault(); focusStatus(); } }}>
      <DialogHeader>
        <DialogTitle className="text-xl">{application.status === "WITHDRAWN" ? "Postulación retirada"
          : available ? "¿Retirar esta postulación?" : "El estado de la postulación cambió"}</DialogTitle>
        <DialogDescription>{application.status === "WITHDRAWN" ? statusDetails.WITHDRAWN
          : available ? "El retiro es permanente. Una vez que lo confirmes, no podrás volver a postularte a esta vacante."
          : `La empresa actualizó el estado a «${applicationStatuses[application.status]}». Solo puedes retirar una postulación en estado «Enviada».`}</DialogDescription>
      </DialogHeader>
      {notice && <p role="status" className="text-sm text-uam-muted">{notice}</p>}
      {request.error && <p role="alert" className="text-sm text-destructive">{request.error.message}</p>}
      {available && <Button variant={needsCheck ? "secondary" : "destructive"} loading={request.loading} className={actionClass}
        onClick={() => void handle(needsCheck)}>{needsCheck ? "Consultar estado" : "Confirmar retiro"}</Button>}
      <DialogClose asChild><Button variant="secondary" disabled={request.loading} className={actionClass}>{available ? "Cancelar" : "Cerrar"}</Button></DialogClose>
    </DialogContent>
  </Dialog>;
}
