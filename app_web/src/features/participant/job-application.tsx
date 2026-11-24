"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useSession } from "@/features/auth/context/session-provider";
import { useApiRequest } from "@/hooks/use-api-request";
import { ApiError, normalizeApiError } from "@/lib/api";
import { tabSessionStore } from "@/lib/auth/tab-session-store";
import {
  APPLICATIONS_PATH, applicationHref, applicationStatuses, applyToVacancy, getApplicationAttempt, getApplications,
  getProfileCvDocument, isUncertainApplicationError, reconcileApplicationAttempt, type ApplicationIntent, type CvSource,
} from "./applications-api";
import { selectedCv } from "./application-cv";
import type { ParticipantJob } from "./job-catalog-api";
import { fileRules } from "./student-profile-api";
import { useDashboardResource } from "./use-dashboard-resource";
import { InternshipEnrollmentField } from "./internship";
import type { InternshipApplyOptions } from "./internship-types";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function newIntent(versionId: string): ApplicationIntent {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return { id: [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-"), versionId };
}

function readIntent(key: string): ApplicationIntent | null {
  try {
    const [id = "", versionId = "", enrollmentId] = (sessionStorage.getItem(key) ?? "").split(":");
    return uuid.test(id) && uuid.test(versionId) ? { id, versionId, enrollmentId } : null;
  } catch {
    return null;
  }
}

function storeIntent(key: string, intent: ApplicationIntent | null) {
  try {
    if (intent) sessionStorage.setItem(key, [intent.id, intent.versionId, intent.enrollmentId ?? ""].join(":"));
    else sessionStorage.removeItem(key);
  } catch {
    // La intención también se conserva en memoria mientras la vista sigue abierta.
  }
}

export function JobApplication({ job, refreshing, onVersionChanged }: { job: ParticipantJob; refreshing: boolean; onVersionChanged: () => void }) {
  const { user } = useSession();
  const storageKey = `uam.application-attempt:${user?.id}:${job.id}`;
  const [intent, setIntent] = useState(() => job.hasApplied ? null : readIntent(storageKey));
  const [success, setSuccess] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [open, setOpen] = useState(false);
  const [canRetry, setCanRetry] = useState(false);
  const pending = useRef(false);
  const originalSource = useRef<CvSource | null>(null);
  const request = useApiRequest<true>();
  const accountEligible = user?.canApply !== false;
  const available = accountEligible && job.status === "OPEN" && job.capacity?.isAcceptingApplications !== false
    && Boolean(job.jobVersionId) && job.internship?.eligible !== false;
  const existing = success ?? job.myApplicationId;

  function remember(value: ApplicationIntent | null) {
    storeIntent(storageKey, value);
    setIntent(value);
    setCanRetry(false);
    if (!value) originalSource.current = null;
  }

  function confirm(id: string) {
    remember(null);
    setSuccess(id);
    setNotice("");
  }

  async function run(task: (signal: AbortSignal, checkSession: () => void) => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setNotice("");
    const token = tabSessionStore.read();
    try {
      await request.execute(async (signal) => {
        function checkSession() {
          if (signal.aborted || token !== tabSessionStore.read()) {
            throw new ApiError({ kind: "aborted", message: "La sesión cambió." });
          }
        }
        checkSession();
        await task(signal, checkSession);
        return true;
      });
    } finally {
      pending.current = false;
    }
  }

  async function resolve(current: ApplicationIntent, signal: AbortSignal, checkSession: () => void, reconcile = false) {
    const result = await (reconcile
      ? reconcileApplicationAttempt(job.id, current, signal)
      : getApplicationAttempt(job.id, current, signal));
    checkSession();
    if (result.state === "SUCCEEDED") {
      confirm(result.applicationId);
      return;
    }
    // Otro intento en otra pestaña puede haber creado la postulación.
    const application = (await getApplications(signal)).find((row) => row.jobId === job.id);
    checkSession();
    if (application) {
      confirm(application.id);
    } else if (result.state === "FAILED") {
      remember(null);
      if (result.errorCode === "JOB_VERSION_CHANGED") {
        setNotice("La vacante cambió. Revisa la versión vigente antes de postular.");
        onVersionChanged();
      } else {
        setNotice("El intento terminó sin registrar la postulación. Puedes iniciar un nuevo envío.");
      }
    } else {
      setCanRetry(result.state === "UNKNOWN" && Boolean(originalSource.current) && current.versionId === job.jobVersionId);
      setNotice(result.state === "PENDING"
        ? "El envío sigue en proceso. Puedes volver a consultar su estado."
        : "El resultado sigue sin confirmarse. Consulta el estado o resuelve el intento antes de iniciar otro.");
    }
  }

  async function send(current: ApplicationIntent, source: CvSource, signal: AbortSignal, checkSession: () => void) {
    let result;
    try {
      result = await applyToVacancy(job.id, current, source, signal);
    } catch (cause) {
      checkSession();
      const error = normalizeApiError(cause);
      if (isUncertainApplicationError(error)) {
        setNotice("No se pudo confirmar el envío. Se conservará el intento para consultar su estado.");
        await resolve(current, signal, checkSession);
        return;
      }
      if (error.code === "ALREADY_APPLIED" || error.code === "PERMANENTLY_WITHDRAWN") {
        const application = (await getApplications(signal)).find((row) => row.jobId === job.id);
        checkSession();
        if (application) {
          confirm(application.id);
          return;
        }
      }
      remember(null);
      if (error.code === "JOB_VERSION_CHANGED" || error.code?.startsWith("INTERNSHIP_")
        || error.code === "CURRICULAR_INTERNSHIP_COMPLETED") onVersionChanged();
      throw error;
    }
    checkSession();
    confirm(result.applicationId);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (intent || !job.jobVersionId || !available || refreshing) return;
    const values = new FormData(event.currentTarget);
    const cv = values.get("cv");
    const selected = values.get("source");
    const enrollmentId = values.get("internshipEnrollmentId");
    if (job.internship && (typeof enrollmentId !== "string" || !enrollmentId)) {
      setNotice("Selecciona una matrícula para enviar la postulación.");
      return;
    }
    const versionId = job.jobVersionId;
    void run(async (signal, checkSession) => {
      const source = typeof selected === "string" && selected !== "file"
        ? { documentId: selected }
        : { file: await selectedCv(cv) };
      checkSession();
      const current = { ...newIntent(versionId), ...(typeof enrollmentId === "string" && enrollmentId ? { enrollmentId } : {}) };
      originalSource.current = source;
      remember(current);
      await send(current, source, signal, checkSession);
    });
  }

  function retry() {
    const source = originalSource.current;
    if (!intent || !source || !canRetry || intent.versionId !== job.jobVersionId) return;
    void run((signal, checkSession) => send(intent, source, signal, checkSession));
  }

  const followHref = existing ? applicationHref(existing) : APPLICATIONS_PATH;
  return <>
    {(existing || job.hasApplied) && <div className="grid min-w-0 justify-items-start gap-2">
      <p className="text-sm text-uam-muted">
        {success ? "Tu postulación está registrada." : job.myApplicationStatus ? applicationStatuses[job.myApplicationStatus] : "Ya postulaste a esta oportunidad."}
      </p>
      <Button asChild size="sm"><Link id="vacancy-application-follow" href={followHref}>Ver seguimiento</Link></Button>
    </div>}
    <Dialog open={open} onOpenChange={(value) => {
      if (pending.current) return;
      if (!value) { request.reset(); setNotice(""); }
      setOpen(value);
    }}>
      {(!existing && !job.hasApplied && (available || intent)) && <DialogTrigger asChild>
        <Button disabled={refreshing}>{intent ? "Revisar intento de postulación" : "Postularme"}</Button>
      </DialogTrigger>}
      <DialogContent className="max-h-[calc(100dvh-1rem)] gap-5 overflow-y-auto wrap-anywhere" showCloseButton={!request.loading}
        onCloseAutoFocus={(event) => {
          if (!success) return;
          const follow = document.getElementById("vacancy-application-follow");
          if (follow) { event.preventDefault(); follow.focus(); }
        }}>
        <DialogHeader className={request.loading ? "pr-0" : undefined}>
          <DialogTitle className="text-xl">{success ? "Postulación registrada" : "¿Enviar tu postulación?"}</DialogTitle>
          <DialogDescription>{success ? "Puedes seguir su avance desde tu historial." : [job.title, job.companyProfile?.companyName].filter(Boolean).join(" · ")}</DialogDescription>
        </DialogHeader>
        {success ? <Button asChild className="self-start sm:whitespace-normal"><Link href={followHref}>Ver mi postulación</Link></Button>
          : intent ? <div className="grid min-w-0 gap-3">
            <p className="text-sm text-uam-muted">Consulta si el envío se registró. Resolver el intento verifica el resultado y cancela ese envío si sigue sin registrarse.</p>
            <Button className="justify-self-start sm:whitespace-normal" loading={request.loading} onClick={() => void run((signal, check) => resolve(intent, signal, check))}>Consultar estado</Button>
            {canRetry && <Button variant="secondary" disabled={request.loading} className="justify-self-start sm:whitespace-normal" onClick={retry}>Reintentar el mismo envío</Button>}
            <Button variant="secondary" disabled={request.loading} className="justify-self-start sm:whitespace-normal" onClick={() => void run((signal, check) => resolve(intent, signal, check, true))}>Resolver intento pendiente</Button>
          </div> : available && open ? <CvForm onSubmit={submit} loading={request.loading || refreshing} internship={job.internship} /> : null}
        {notice && <p role="status" className="text-sm text-uam-muted">{notice}</p>}
        {request.error && <p role="alert" className="text-sm text-destructive">{request.error.message}</p>}
        <DialogClose asChild><Button variant="secondary" disabled={request.loading} className="self-start">{success ? "Cerrar" : "Cancelar"}</Button></DialogClose>
      </DialogContent>
    </Dialog>
    {!existing && !job.hasApplied && !intent && !available && <div className="grid gap-2 text-sm text-uam-muted">
      <p>{job.internship?.eligible === false ? job.internship.message : accountEligible
        ? "Esta vacante no recibe postulaciones." : "Tu cuenta necesita completar la verificación institucional para postular."}</p>
      {job.internship?.applicationId && <Button asChild size="sm" variant="secondary" className="justify-self-start">
        <Link href={applicationHref(job.internship.applicationId)}>Ver seguimiento de pasantía</Link>
      </Button>}
    </div>}
  </>;
}

function CvForm({ onSubmit, loading, internship }: {
  onSubmit: (event: FormEvent<HTMLFormElement>) => void; loading: boolean; internship?: InternshipApplyOptions;
}) {
  const profile = useDashboardResource(getProfileCvDocument);
  const documentId = profile.data?.currentCvDocumentId;
  const [useProfile, setUseProfile] = useState(false);
  return <form className="grid min-w-0 gap-3" onSubmit={onSubmit} noValidate>
    {internship?.enrollments && <InternshipEnrollmentField enrollments={internship.enrollments} />}
    <fieldset disabled={loading} className="grid min-w-0 gap-2 text-sm">
      <legend className="mb-2 font-semibold">CV privado</legend>
      {profile.loading && <p role="status" className="text-uam-muted">Consultando el CV de tu perfil…</p>}
      {profile.error && <div className="grid gap-1">
        <p role="status" className="text-uam-muted">No se pudo consultar el CV de tu perfil. Puedes adjuntar un CV.</p>
        <Button variant="secondary" size="sm" className="justify-self-start" onClick={() => void profile.reload()}>Volver a consultar</Button>
      </div>}
      {documentId && <label className="flex items-start gap-2">
        <input className="mt-1 accent-primary" type="radio" name="source" value={documentId} checked={useProfile} onChange={() => setUseProfile(true)} />
        Usar el CV de mi perfil
      </label>}
      {documentId && <label className="flex items-start gap-2">
        <input className="mt-1 accent-primary" type="radio" name="source" value="file" checked={!useProfile} onChange={() => setUseProfile(false)} />
        Adjuntar otro PDF
      </label>}
      {(!useProfile || !documentId) && <label className="grid min-w-0 gap-1">
        Archivo de CV (PDF, DOCX, JPG, JPEG o PNG, hasta {fileRules.cv.max} MB)
        <Input name="cv" type="file" accept={fileRules.cv.accept} className="min-w-0 file:max-w-full file:text-primary" />
      </label>}
      <p className="text-xs text-uam-muted">El CV se comparte mediante acceso autorizado para esta candidatura.</p>
    </fieldset>
    <Button type="submit" loading={loading} className="justify-self-start sm:whitespace-normal">Confirmar y enviar</Button>
  </form>;
}
