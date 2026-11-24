"use client";

import { useState } from "react";
import { ArrowRight, Building2, LockKeyhole } from "lucide-react";
import Link from "next/link";

import { ParticipantLayout } from "@/components/layout/participant-layout";
import { BrandLogo } from "@/components/shared/brand-logo";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useSession } from "@/features/auth/context/session-provider";
import type { AuthenticatedSessionUser } from "@/types/api";
import { getParticipantProfile, getRecommendations, type ParticipantProfile } from "./dashboard-api";
import { APPLICATIONS_PATH, getApplications } from "./applications-api";
import { ApplicationPreview, DashboardDialog, ExplorePreview, JobDetails, ProfilePreferences, Resource, SavedPreview } from "./dashboard-panels";
import { getProfileCompletion } from "./profile-completion";
import { useDashboardResource } from "./use-dashboard-resource";
import { jobHref, JOBS_PATH } from "./job-catalog-api";
import { JobSavedButton } from "./job-saved-button";
import { PROFILE_PATH } from "./student-profile-api";

const destinations = {
  home: "/student-dashboard",
  jobs: JOBS_PATH,
  applications: APPLICATIONS_PATH,
  profile: PROFILE_PATH,
};

export function ParticipantDashboard() {
  const { user } = useSession();
  return user ? <DashboardForAccount key={user.id} user={user} /> : null;
}

function DashboardForAccount({ user }: { user: AuthenticatedSessionUser }) {
  const profile = useDashboardResource(getParticipantProfile);
  const recommendations = useDashboardResource(getRecommendations);
  const applications = useDashboardResource(getApplications);
  const [updatedProfile, setUpdatedProfile] = useState<ParticipantProfile | null>(null);
  const [savedChanges, setSavedChanges] = useState<Record<string, { before: boolean; after: boolean }>>({});
  const student = updatedProfile ?? profile.data;
  const firstName = student?.firstName?.trim() || user.firstName?.trim();
  const counts = recommendations.data?.counts;
  const savedCount = counts ? counts.saved + Object.values(savedChanges).reduce(
    (count, { before, after }) => count + Number(after) - Number(before), 0,
  ) : null;
  const reviewCount = applications.data?.filter(({ status }) => status === "REVIEWING").length;
  const explore = (className?: string, variant: "primary" | "link" = "primary", label = "Explorar vacantes") => (
    <DashboardDialog
      title="Explorar vacantes"
      description="Vista inicial de las oportunidades abiertas."
      trigger={<Button variant={variant} className={className}>{label} <ArrowRight aria-hidden="true" data-icon="inline-end" /></Button>}
    >
      <ExplorePreview />
      <Button asChild variant="secondary"><Link href={JOBS_PATH}>Abrir catálogo completo</Link></Button>
    </DashboardDialog>
  );

  return (
    <ParticipantLayout destinations={destinations}>
      <div className="participant-dashboard">
        <section className="participant-hero" aria-labelledby="saludo">
          <div className="participant-hero__copy">
            <p className="participant-hero__eyebrow"><span>Tu espacio / Tu siguiente paso</span><span>Mi espacio UAM</span></p>
            <h1 id="saludo">{firstName ? `Hola, ${firstName}` : "Hola"}</h1>
            {student?.major && (
              <p className="participant-hero__academic">
                {student.major}
                {student.graduationYear && <> <span aria-hidden="true">·</span> {student.graduationYear}</>}
                {student.cif && <> <span aria-hidden="true">·</span> CIF <span>{student.cif}</span></>}
              </p>
            )}
            <p className="participant-hero__intro">Descubre oportunidades que conectan con tu perfil.</p>
            {explore("participant-hero__action")}
          </div>
          <div className="participant-hero__mark" aria-hidden="true">
            <span>UAM</span>
            <div><BrandLogo variant="jaguar" decorative className="w-36 max-w-full" /></div>
          </div>
        </section>

        <section className="participant-profile" id="progreso-perfil" tabIndex={-1} aria-label="Tu perfil profesional">
          <Resource {...profile} data={student} title="el perfil">
            {(value) => {
              const { percent, missing } = getProfileCompletion(value);
              return <>
                <div className="participant-profile__summary">
                  <h2>Tu perfil profesional</h2>
                  <div className="participant-profile__progress">
                    <strong>{percent} %</strong>
                    <progress value={percent} max={100} aria-label="Completitud del perfil" />
                  </div>
                </div>
                <div className="participant-profile__action">
                  {missing.length === 0 ? <p className="text-sm text-uam-success">Tu perfil está completo.</p> : (
                    <DashboardDialog
                      title="Completar perfil"
                      description="Consulta los datos pendientes y actualiza tu departamento y disponibilidad."
                      trigger={<Button variant="link" className="participant-profile__button">Completar perfil <ArrowRight aria-hidden="true" data-icon="inline-end" /></Button>}
                    >
                      <ul className="list-disc pl-5 text-sm text-uam-muted">{missing.map((item) => <li key={item}>{item}</li>)}</ul>
                      <ProfilePreferences profile={value} onSaved={setUpdatedProfile} />
                      <Button asChild variant="secondary" className="sm:whitespace-normal"><Link href={`${PROFILE_PATH}/completion`}>Ver completitud del perfil</Link></Button>
                    </DashboardDialog>
                  )}
                </div>
              </>;
            }}
          </Resource>
        </section>

        <section className="participant-metrics" aria-label="Resumen de oportunidades">
          <Metric label="Postulaciones" value={applications.data?.length} caption={reviewCount === undefined ? undefined : `${reviewCount} en revisión`} href={APPLICATIONS_PATH} />
          <Metric label="Vacantes guardadas" value={savedCount}>
            <DashboardDialog
              title="Vacantes guardadas"
              description="Revisa tus oportunidades guardadas más recientes."
              trigger={<Button variant="link" className="participant-metric__shortcut">Ver guardadas <span aria-hidden="true">→</span></Button>}
            >
              <SavedPreview />
              <Button asChild variant="secondary"><Link href={`${JOBS_PATH}?view=saved`}>Ver todas las guardadas</Link></Button>
            </DashboardDialog>
          </Metric>
          <Metric label="Recomendadas" value={counts?.recommended} caption="Según tus preferencias" className="participant-metric--recommendations" />
        </section>

        <section className="participant-recommendations" id="oportunidades" tabIndex={-1} aria-labelledby="titulo-oportunidades">
          <div className="participant-section-heading">
            <h2 id="titulo-oportunidades">Oportunidades para ti</h2>
            {explore("participant-explore-inline", "link", "Explorar")}
          </div>
          {counts && <p className="participant-mobile-count">{counts.recommended} oportunidades recomendadas</p>}
          <Resource {...recommendations} title="las recomendaciones">
            {({ jobs }) => jobs.length ? (
              <ul className="participant-jobs">
                {jobs.map((job) => (
                  <JobDetails key={job.id} job={job} href={jobHref(job.id, "view=recommended")}>
                    <JobSavedButton id={job.id} title={job.title} icon dashboard
                      saved={savedChanges[job.id]?.after ?? Boolean(job.saved)}
                      onSaved={(after) => setSavedChanges((previous) => ({
                        ...previous,
                        [job.id]: { before: Boolean(job.saved), after },
                      }))} />
                  </JobDetails>
                ))}
              </ul>
            ) : <EmptyState title="Aún no hay oportunidades recomendadas" description="Puedes explorar las vacantes abiertas desde este inicio." icon={<Building2 aria-hidden="true" />} />}
          </Resource>
          <Link href={`${JOBS_PATH}?view=recommended`} className="justify-self-start text-sm font-semibold text-primary underline-offset-4 hover:underline">Ver todas las recomendadas</Link>
          {explore("participant-explore-mobile")}
        </section>

        <section className="participant-recent" id="actividad" tabIndex={-1} aria-labelledby="titulo-actividad">
          <h2 id="titulo-actividad">Actividad reciente</h2>
          <Resource {...applications} title="las postulaciones">
            {(items) => <ApplicationPreview applications={items} />}
          </Resource>
        </section>
        <p className="participant-private"><LockKeyhole aria-hidden="true" /> Tu CV es privado. Solo se comparte mediante una postulación y acceso autorizado.</p>
      </div>
    </ParticipantLayout>
  );
}

function Metric({ label, value, caption, href, className, children }: {
  label: string; value?: number | null; caption?: string; href?: string; className?: string; children?: React.ReactNode;
}) {
  return (
    <Card className={`participant-metric ${className ?? ""}`}>
      <CardContent>
        <h2>{label}</h2>
        <p aria-label={value == null ? `${label}: dato aún no disponible` : `${label}: ${value}`}>{value == null ? "—" : String(value).padStart(2, "0")}</p>
        {caption && (href ? <a href={href}>{caption}</a> : <small>{caption}</small>)}
        {children}
      </CardContent>
    </Card>
  );
}
