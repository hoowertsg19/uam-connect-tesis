import Link from "next/link";
import type { ElementType } from "react";
import {
  ArrowUpRight,
  MapPin,
  Clock3,
  CalendarDays,
  Wallet,
  Mail,
  Users,
  FileText,
  ListChecks,
  Gift,
  GraduationCap,
  BriefcaseBusiness,
  Layers3,
} from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { VacancyRichText } from "./vacancy-rich-text";
import { statusLabel, number } from "@/lib/adminPresentation";
import { waitingLabel, type JobDetail } from "@/lib/adminManagement";
function dateLabel(value?: string | null) {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(+date)
    ? new Intl.DateTimeFormat("es-NI", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "America/Managua",
      }).format(date)
    : "Por definir";
}
export function VacancyStatus({ state }: { state: string }) {
  return (
    <Badge variant="secondary" className="vacancy-status" data-state={state}>
      <span aria-hidden="true" />
      {statusLabel(state)}
    </Badge>
  );
}
export function VacancyHero({ job }: { job: JobDetail }) {
  const TypeIcon =
    job.opportunityType === "INTERNSHIP" ? GraduationCap : BriefcaseBusiness;
  return (
    <section
      className="vacancy-detail-hero"
      aria-label="Resumen de la oportunidad"
    >
      <div className="vacancy-hero-art" aria-hidden="true">
        <BriefcaseBusiness />
      </div>
      <div className="vacancy-hero-heading">
        <div className="vacancy-hero-topline">
          <span className="admin-eyebrow">
            <TypeIcon className="size-4" aria-hidden="true" />
            {job.opportunityType
              ? statusLabel(job.opportunityType)
              : "Oportunidad"}{" "}
            · Expediente
          </span>
          <VacancyStatus state={job.status} />
        </div>
        <h1>{job.title}</h1>
        <Link
          className="vacancy-company-link"
          href={`/dashboard/empresas/${encodeURIComponent(job.companyProfileId)}`}
        >
          <span className="vacancy-company-monogram" aria-hidden="true">
            {(job.companyProfile?.companyName || "E").slice(0, 1)}
          </span>
          <span>{job.companyProfile?.companyName || "Consultar empresa"}</span>
          <ArrowUpRight className="size-4" aria-hidden="true" />
        </Link>
        <div className="vacancy-hero-tags">
          {job.location && (
            <span>
              <MapPin className="size-3.5" aria-hidden="true" />
              {job.location}
            </span>
          )}
          {job.modality && (
            <span>
              <Layers3 className="size-3.5" aria-hidden="true" />
              {statusLabel(job.modality)}
            </span>
          )}
          {job.status === "PENDING_APPROVAL" && (
            <span>
              <Clock3 className="size-3.5" aria-hidden="true" />
              {waitingLabel(job.waitingHours)}
            </span>
          )}
        </div>
      </div>
      <dl className="vacancy-hero-stats">
        <div>
          <dt>
            <Users aria-hidden="true" />
            Cupos ofertados
          </dt>
          <dd>
            {job.slotsAvailable != null ? number(job.slotsAvailable) : "—"}
          </dd>
        </div>
        <div>
          <dt>
            <FileText aria-hidden="true" />
            Postulaciones
          </dt>
          <dd>
            {job._count?.applications != null
              ? number(job._count.applications)
              : "—"}
          </dd>
        </div>
        <div>
          <dt>
            <CalendarDays aria-hidden="true" />
            Fecha límite
          </dt>
          <dd className="vacancy-deadline">
            {dateLabel(job.applicationDeadline)}
          </dd>
        </div>
      </dl>
    </section>
  );
}
function Fact({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value?: string | null;
  icon: ElementType;
}) {
  return (
    <div className="vacancy-fact">
      <span className="vacancy-fact-icon" aria-hidden="true">
        <Icon />
      </span>
      <div>
        <dt>{label}</dt>
        <dd>
          {value?.trim() ? (
            <VacancyRichText text={value} />
          ) : (
            <span className="vacancy-content-empty">Por especificar</span>
          )}
        </dd>
      </div>
    </div>
  );
}
function ContentSection({
  title,
  description,
  text,
  icon: Icon,
  kind,
}: {
  title: string;
  description: string;
  text?: string | null;
  icon: ElementType;
  kind: string;
}) {
  return (
    <Card className="vacancy-content-section" data-kind={kind}>
      <CardHeader>
        <div className="vacancy-section-heading">
          <span className="vacancy-section-icon" aria-hidden="true">
            <Icon />
          </span>
          <div>
            <CardTitle>
              <h2>{title}</h2>
            </CardTitle>
            <CardDescription>{description}</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <VacancyRichText text={text} />
      </CardContent>
    </Card>
  );
}
export function VacancyContent({ job }: { job: JobDetail }) {
  const salary = job.offersSalary
    ? job.salaryRange ||
      [job.salaryMin, job.salaryMax].filter((v) => v != null).join(" – ") ||
      "Remuneración por confirmar"
    : "No indicada por la empresa";
  return (
    <>
      <Card className="vacancy-conditions">
        <CardHeader>
          <CardTitle>
            <h2>Condiciones de la oferta</h2>
          </CardTitle>
          <CardDescription>
            {job.status === "PENDING_APPROVAL"
              ? "Información del envío que estás revisando."
              : "Información conservada para esta oportunidad."}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6">
          <dl className="vacancy-facts-grid">
            <Fact label="Ubicación" value={job.location} icon={MapPin} />
            <Fact label="Horario" value={job.schedule} icon={Clock3} />
            <Fact label="Remuneración" value={salary} icon={Wallet} />
            <Fact
              label="Contacto de la oferta"
              value={job.contactDetails}
              icon={Mail}
            />
            <Fact
              label="Límite de postulaciones"
              value={
                job.applicationLimit != null
                  ? number(job.applicationLimit)
                  : null
              }
              icon={Users}
            />
            <Fact
              label="Modalidad"
              value={job.modality ? statusLabel(job.modality) : null}
              icon={Layers3}
            />
          </dl>
          <section
            className="vacancy-careers"
            aria-label="Carreras a las que se dirige"
          >
            <h3>
              <GraduationCap className="size-4" aria-hidden="true" />
              Perfil académico
            </h3>
            <div className="flex flex-wrap gap-2">
              {job.targetCareers?.length ? (
                job.targetCareers.map((career) => (
                  <Badge variant="outline" key={career}>
                    {career}
                  </Badge>
                ))
              ) : (
                <span className="vacancy-content-empty">
                  Carreras por especificar
                </span>
              )}
            </div>
          </section>
        </CardContent>
      </Card>
      <ContentSection
        kind="description"
        title="Sobre la oportunidad"
        description="Funciones, alcance y propósito del puesto."
        text={job.description}
        icon={FileText}
      />
      <ContentSection
        kind="requirements"
        title="Perfil que busca la empresa"
        description="Conocimientos y experiencia para participar."
        text={job.requirements}
        icon={ListChecks}
      />
      <ContentSection
        kind="benefits"
        title="Beneficios y condiciones"
        description="Lo que la empresa ofrece para esta experiencia."
        text={job.benefitsConditions}
        icon={Gift}
      />
    </>
  );
}
