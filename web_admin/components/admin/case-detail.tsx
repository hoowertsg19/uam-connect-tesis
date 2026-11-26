"use client";
import { CompanyOperationCard } from "@/components/admin/company-operation-card";
import Link from "next/link";
import { paginateRows } from "@/lib/dashboardState";
import { useCallback, useRef, useState } from "react";
import {
  Building2,
  ArrowLeft,
  RefreshCw,
  ShieldCheck,
  History,
  Archive,
  Eye,
  EyeOff,
} from "lucide-react";
import { toast } from "sonner";
import AnimatedContent from "@/components/AnimatedContent";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Field,
  FieldLabel,
  FieldDescription,
  FieldGroup,
} from "@/components/ui/field";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import {
  AdminPagination,
  AdminPageHeader,
  AdminLoading,
  AdminError,
  useAdminQuery,
  errorMessage,
} from "./admin-ui";
import { ReviewAssistant } from "./review-assistant";
import { VacancyHero, VacancyContent } from "./vacancy-content";
import {
  getCompanyDetail,
  getJobDetail,
  type CompanyDetail,
  type JobDetail,
  type Decision,
} from "@/lib/adminManagement";
import {
  approveCompany,
  rejectCompany,
  updateJobStatus,
} from "@/lib/apiClient";
import {
  statusLabel,
  dateTime,
  eventLabel,
  readableText,
} from "@/lib/adminPresentation";
export function DecisionHistory({ decisions }: { decisions: Decision[] }) {
  const [page, setPage] = useState(1);
  const paging = paginateRows(decisions, page, 8);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <History className="size-5" />
          Decisiones anteriores
        </CardTitle>
        <CardDescription>
          Consulta los motivos y quién realizó cada revisión.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {decisions.length ? (
          <ol className="admin-case-history">
            {paging.rows.map((d, i) => (
              <li key={i}>
                <div className="flex flex-wrap justify-between gap-2">
                  <Badge variant="secondary">{statusLabel(d.decision)}</Badge>
                  <time className="text-xs text-muted-foreground">
                    {dateTime(d.createdAt)}
                  </time>
                </div>
                <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">
                  {readableText(d.reason || "Sin observaciones adicionales.")}
                </p>
                <p className="mt-2 text-xs text-muted-foreground">{d.actor}</p>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-muted-foreground">
            Esta solicitud aún no tiene decisiones registradas.
          </p>
        )}
        {paging.totalPages > 1 && (
          <AdminPagination
            page={paging.page}
            pages={paging.totalPages}
            total={paging.total}
            busy={false}
            onChange={setPage}
          />
        )}
      </CardContent>
    </Card>
  );
}
const recruiterAcademicLevels: Record<string, string> = {
  SECONDARY: "Secundaria",
  HIGHER_TECHNICAL: "Técnico superior",
  UNIVERSITY_IN_PROGRESS: "Universitario en curso",
  BACHELOR_ENGINEERING: "Licenciatura / Ingeniería",
  SPECIALIZATION: "Especialización",
  MASTERS: "Maestría",
  DOCTORATE: "Doctorado",
  OTHER: "Otro",
};

function Info({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="grid min-w-0 gap-1.5">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="whitespace-pre-wrap break-words text-sm leading-relaxed">
        {value?.trim() || "No especificado"}
      </dd>
    </div>
  );
}
export function CaseDetail({
  kind,
  id,
  listQuery = "",
}: {
  listQuery?: string;
  kind: "companies" | "jobs";
  id: string;
}) {
  const companies = kind === "companies";
  const listPath = companies ? "/dashboard/empresas" : "/dashboard/vacantes";
  const backHref =
    listPath +
    (listQuery ? "?" + new URLSearchParams(listQuery).toString() : "");
  const loader = useCallback(
    () => (companies ? getCompanyDetail(id) : getJobDetail(id)),
    [companies, id],
  );
  const { data, loading, error, refresh } = useAdminQuery<
    CompanyDetail | JobDetail
  >(loader);
  const [action, setAction] = useState<"APPROVE" | "REJECT" | "ARCHIVE" | null>(
      null,
    ),
    [reason, setReason] = useState(""),
    [password, setPassword] = useState(""),
    [showPassword, setShowPassword] = useState(false),
    [busy, setBusy] = useState(false),
    [actionError, setActionError] = useState("");
  const lock = useRef(false);
  const [relatedPage, setRelatedPage] = useState(1),
    [eventPage, setEventPage] = useState(1);
  function start(next: "APPROVE" | "REJECT" | "ARCHIVE", draft = "") {
    setAction(next);
    setReason(draft);
    setPassword("");
    setShowPassword(false);
    setActionError("");
  }
  async function confirm() {
    if (!data || !action || lock.current) return;
    if (action !== "APPROVE" && reason.trim().length < 5) {
      setActionError("Explica el motivo con al menos cinco caracteres.");
      return;
    }
    if (companies && action === "APPROVE" && !password) {
      setActionError("Introduce tu contraseña para confirmar la aprobación.");
      return;
    }
    lock.current = true;
    setBusy(true);
    setActionError("");
    try {
      if (companies) {
        if (action === "APPROVE") await approveCompany(data.id, password);
        else await rejectCompany(data.id, reason.trim(), password || undefined);
      } else {
        const job = data as JobDetail;
        await updateJobStatus(data.id, {
          status:
            action === "APPROVE"
              ? "OPEN"
              : action === "REJECT"
                ? "REJECTED"
                : "ARCHIVED",
          reason: reason.trim() || undefined,
          reviewRequestEventId: job.reviewRequestEventId,
        });
      }
      toast.success(
        action === "APPROVE"
          ? companies
            ? "Empresa habilitada"
            : "Vacante publicada"
          : action === "REJECT"
            ? "Revisión registrada con sus observaciones"
            : "Vacante archivada",
        {
          description:
            action === "ARCHIVE"
              ? "El expediente y su historial se conservarán."
              : "La empresa recibirá la resolución en sus avisos.",
        },
      );
      setAction(null);
      setPassword("");
      await refresh();
    } catch (e) {
      setActionError(
        errorMessage(
          e,
          "No pudimos aplicar la decisión. Revisa el expediente y vuelve a intentarlo.",
        ),
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  if (loading) return <AdminLoading />;
  if (error || !data)
    return (
      <AdminError
        message={error || "No encontramos este expediente."}
        onRetry={() => void refresh()}
      />
    );
  const company = data as CompanyDetail,
    job = data as JobDetail,
    state = companies ? company.approvalStatus : job.status,
    pending = companies ? state === "PENDING" : state === "PENDING_APPROVAL";
  return (
    <div
      className={companies ? "grid gap-6" : "grid gap-6 admin-vacancy-detail"}
    >
      <div className="flex flex-wrap justify-between gap-3">
        <Button variant="ghost" asChild>
          <Link href={backHref}>
            <ArrowLeft data-icon="inline-start" />
            Volver a {companies ? "empresas" : "vacantes"}
          </Link>
        </Button>
        <Button
          variant="outline"
          onClick={() => void refresh()}
          disabled={busy}
        >
          <RefreshCw data-icon="inline-start" />
          Actualizar expediente
        </Button>
      </div>
      <AnimatedContent trigger="mount" distance={12} duration={0.35}>
        {companies ? (
          <div className="grid gap-5">
            <AdminPageHeader
              title={company.companyName}
              description="Expediente de empresa y participación en el programa."
              eyebrow="Expediente institucional"
              icon={Building2}
            />
            <Badge variant="secondary" className="justify-self-start">
              {statusLabel(state)}
            </Badge>
          </div>
        ) : (
          <VacancyHero job={job} />
        )}
      </AnimatedContent>
      <div className="admin-case-layout">
        <div className="grid min-w-0 content-start gap-6">
          {companies ? (
            <Card>
              <CardHeader>
                <CardTitle>Información de la empresa</CardTitle>
                <CardDescription>
                  Datos suministrados por la empresa.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <h3 className="mb-3 font-semibold">Información del reclutador</h3>
                <dl className="mb-6 grid gap-6 sm:grid-cols-2">
                  <Info label="Contacto" value={company.contactName} />
                  <Info label="Teléfono personal del reclutador" value={company.phone} />
                  <Info label="Cargo del reclutador" value={company.recruiterJobTitle} />
                  <Info label="Nivel académico" value={recruiterAcademicLevels[company.recruiterAcademicLevel ?? ""]} />
                </dl>
                <h3 className="mb-3 font-semibold">Información de la empresa</h3>
                <dl className="grid gap-6 sm:grid-cols-2">
                  <Info label="Correo" value={company.user?.email} />
                  <Info label="Teléfono corporativo" value={company.corporatePhone} />
                  <Info label="Extensión" value={company.phoneExtension} />
                  <Info label="NIF" value={company.nif} />
                  <Info label="Sector" value={company.sector} />
                  <Info label="Ubicación" value={company.location} />
                  <div className="sm:col-span-2">
                    <Info label="Dirección" value={company.officeAddress} />
                    <Info label="Sitio web" value={company.website} />
                  </div>
                  <div className="sm:col-span-2">
                    <Info
                      label="Acerca de la empresa"
                      value={company.description}
                    />
                  </div>
                </dl>
              </CardContent>
            </Card>
          ) : (
            <VacancyContent job={job} />
          )}
          {companies && <CompanyOperationCard id={company.id} />}
          {!companies && (
            <ReviewAssistant
              key={job.id + job.updatedAt + job.reviewRequestEventId}
              job={job}
              onUseDraft={(draft) => start("REJECT", draft)}
            />
          )}
          {companies && (
            <Card>
              <CardHeader>
                <CardTitle>Oportunidades de esta empresa</CardTitle>
                <CardDescription>
                  {company._count?.jobs ?? 0} ofertas registradas
                </CardDescription>
              </CardHeader>
              <CardContent>
                {company.jobs.length ? (
                  <ul className="grid gap-2">
                    {paginateRows(company.jobs, relatedPage, 8).rows.map(
                      (j) => (
                        <li key={j.id}>
                          <Link
                            className="admin-related-case"
                            href={`/dashboard/vacantes/${encodeURIComponent(j.id)}`}
                          >
                            <span>{j.title}</span>
                            <Badge variant="secondary">
                              {statusLabel(j.status)}
                            </Badge>
                          </Link>
                        </li>
                      ),
                    )}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    La empresa todavía no ha creado oportunidades.
                  </p>
                )}
                {company.jobs.length > 8 && (
                  <AdminPagination
                    page={paginateRows(company.jobs, relatedPage, 8).page}
                    pages={
                      paginateRows(company.jobs, relatedPage, 8).totalPages
                    }
                    total={company.jobs.length}
                    busy={false}
                    onChange={setRelatedPage}
                  />
                )}
              </CardContent>
            </Card>
          )}
          {!companies && (
            <Card>
              <CardHeader>
                <CardTitle>Recorrido de la oportunidad</CardTitle>
              </CardHeader>
              <CardContent>
                <ol className="admin-case-history">
                  {paginateRows(job.events, eventPage, 8).rows.map(
                    (event, i) => (
                      <li key={i}>
                        <p className="text-sm font-medium">
                          {eventLabel(event.eventType)}
                        </p>
                        {event.toStatus && (
                          <p className="mt-1 text-sm text-muted-foreground">
                            {event.fromStatus
                              ? `${statusLabel(event.fromStatus)} → `
                              : ""}
                            {statusLabel(event.toStatus)}
                          </p>
                        )}
                        <time className="mt-2 block text-xs text-muted-foreground">
                          {dateTime(event.createdAt)}
                        </time>
                      </li>
                    ),
                  )}
                </ol>
                {!job.events.length && (
                  <p className="text-sm text-muted-foreground">
                    No hay cambios registrados todavía.
                  </p>
                )}
                {job.events.length > 8 && (
                  <AdminPagination
                    page={paginateRows(job.events, eventPage, 8).page}
                    pages={paginateRows(job.events, eventPage, 8).totalPages}
                    total={job.events.length}
                    busy={false}
                    onChange={setEventPage}
                  />
                )}
              </CardContent>
            </Card>
          )}
        </div>
        <aside className="grid min-w-0 content-start gap-6">
          <Card
            className={
              companies
                ? "admin-resolution-card"
                : "admin-resolution-card vacancy-resolution-card"
            }
          >
            <CardHeader>
              <CardTitle>
                {companies
                  ? "Resolver con contexto"
                  : "Resolución de la oferta"}
              </CardTitle>
              <CardDescription>
                {pending
                  ? "Revisa los datos y el historial antes de confirmar tu decisión."
                  : state === "CLOSED" && !companies
                    ? "Puedes archivar esta oportunidad cerrada conservando su historial."
                    : "Este expediente está disponible para consulta."}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
              {pending ? (
                <>
                  <Button onClick={() => start("APPROVE")}>
                    <ShieldCheck data-icon="inline-start" />
                    {companies ? "Aprobar empresa" : "Aprobar y publicar"}
                  </Button>
                  <Button variant="outline" onClick={() => start("REJECT")}>
                    Rechazar con observaciones
                  </Button>
                </>
              ) : !companies && state === "CLOSED" ? (
                <Button variant="outline" onClick={() => start("ARCHIVE")}>
                  <Archive data-icon="inline-start" />
                  Archivar vacante
                </Button>
              ) : (
                <p className="text-sm text-muted-foreground">
                  La última resolución se conserva en el historial.
                </p>
              )}
            </CardContent>
            {!companies && (
              <CardFooter>
                <Button variant="link" asChild>
                  <Link
                    href={`/dashboard/empresas/${encodeURIComponent(job.companyProfileId)}`}
                  >
                    Consultar empresa
                  </Link>
                </Button>
              </CardFooter>
            )}
          </Card>
          <DecisionHistory decisions={data.decisions} />
        </aside>
      </div>
      <Dialog
        open={!!action}
        onOpenChange={(open) => {
          if (!busy && !open) {
            setAction(null);
            setPassword("");
          }
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {action === "APPROVE"
                ? "Confirmar aprobación"
                : action === "ARCHIVE"
                  ? "Archivar esta vacante"
                  : "Revisar observaciones y rechazar"}
            </DialogTitle>
            <DialogDescription>
              {action === "APPROVE"
                ? companies
                  ? "La empresa podrá acceder al programa y recibirá sus instrucciones de acceso."
                  : "Se publicará la copia de la oferta enviada a revisión."
                : action === "ARCHIVE"
                  ? "Se conservarán las postulaciones y el historial del proceso."
                  : "La empresa recibirá el motivo que escribas a continuación. Puedes editar el borrador antes de confirmar."}
            </DialogDescription>
          </DialogHeader>
          <form
            className="grid gap-6"
            onSubmit={(e) => {
              e.preventDefault();
              void confirm();
            }}
          >
            <FieldGroup>
              {action !== "APPROVE" && (
                <Field>
                  <FieldLabel htmlFor="case-reason">
                    Motivo y observaciones
                  </FieldLabel>
                  <textarea
                    id="case-reason"
                    className="admin-textarea"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    maxLength={5000}
                    rows={7}
                    disabled={busy}
                  />
                  <FieldDescription>
                    Explica los ajustes necesarios con indicaciones claras y
                    concretas.
                  </FieldDescription>
                </Field>
              )}
              {companies && (
                <Field>
                  <FieldLabel htmlFor="case-password">
                    {action === "APPROVE"
                      ? "Tu contraseña de administrador"
                      : "Tu contraseña (opcional)"}
                  </FieldLabel>
                  <div className="flex gap-2">
                    <Input
                      id="case-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={busy}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      aria-label={
                        showPassword
                          ? "Ocultar contraseña"
                          : "Mostrar contraseña"
                      }
                      onClick={() => setShowPassword((v) => !v)}
                    >
                      {showPassword ? <EyeOff /> : <Eye />}
                    </Button>
                  </div>
                </Field>
              )}
              {actionError && (
                <Alert variant="destructive">
                  <AlertTitle>No se aplicó la decisión</AlertTitle>
                  <AlertDescription>{actionError}</AlertDescription>
                </Alert>
              )}
            </FieldGroup>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  setAction(null);
                  setPassword("");
                }}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "Guardando decisión…" : "Confirmar decisión"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
