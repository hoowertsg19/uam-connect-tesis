"use client";

import { useState } from "react";
import { ArrowRight, Bookmark, BriefcaseBusiness, Check, ChevronRight, ClipboardList, Clock3, Flag, LockKeyhole, Sparkles, type LucideIcon } from "lucide-react";
import Link from "next/link";

import { DashboardBanner } from "@/components/layout/dashboard-banner";
import styles from "@/components/layout/dashboards.module.css";
import { Button } from "@/components/ui/button";
import { useSession } from "@/features/auth/context/session-provider";
import type { AuthenticatedSessionUser } from "@/types/api";
import { getParticipantProfile, getRecommendations, getSavedJobs, type ParticipantProfile } from "./dashboard-api";
import { APPLICATIONS_PATH, getApplications } from "./applications-api";
import { ApplicationPreview, DashboardDialog, ExplorePreview, ProfilePreferences, RecommendedJobs, Resource, SavedJobsPanel } from "./dashboard-panels";
import { getProfileCompletion } from "./profile-completion";
import { useDashboardResource } from "./use-dashboard-resource";
import { JOBS_PATH } from "./job-catalog-api";
import { PROFESSIONAL_PREFERENCES_PATH } from "./notifications-api";
import { PROFILE_PATH } from "./student-profile-api";

const recommendedHref = `${JOBS_PATH}?view=recommended`;
const savedHref = `${JOBS_PATH}?view=saved`;

export function ParticipantDashboard() {
  const { user } = useSession();
  return user ? <DashboardForAccount key={user.id} user={user} /> : null;
}

function DashboardForAccount({ user }: { user: AuthenticatedSessionUser }) {
  const profile = useDashboardResource(getParticipantProfile);
  const recommendations = useDashboardResource(getRecommendations);
  const applications = useDashboardResource(getApplications);
  const saved = useDashboardResource(getSavedJobs);
  const [updatedProfile, setUpdatedProfile] = useState<ParticipantProfile | null>(null);
  const [savedChanges, setSavedChanges] = useState<Record<string, { before: boolean; after: boolean }>>({});
  const student = updatedProfile ?? profile.data;
  const firstName = student?.firstName?.trim() || user.firstName?.trim();
  const counts = recommendations.data?.counts;
  const savedCount = counts ? counts.saved + Object.values(savedChanges).reduce(
    (count, { before, after }) => count + Number(after) - Number(before), 0,
  ) : null;
  const completion = student ? getProfileCompletion(student) : null;
  const profileItems = student ? getProfileItems(student) : null;

  return (
    <div className={`${styles.dashboard} ${styles.student}`}>
      <div className={`${styles.stack} ${styles.studentMain}`}>
        <DashboardBanner portal="student">
          <h1 id="dashboard-greeting">{firstName ? `Hola, ${firstName}` : "Hola"}</h1>
          {student?.major && (
            <p className={styles.academic}>
              {student.major}
              {student.graduationYear && <> <span aria-hidden="true">·</span> {student.graduationYear}</>}
              {student.cif && <> <span aria-hidden="true">·</span> CIF <span>{student.cif}</span></>}
            </p>
          )}
          <p>Descubre vacantes, conéctate con organizaciones e impulsa tu desarrollo profesional.</p>
          <div className={styles.bannerActions}>
            <DashboardDialog title="Explorar vacantes" description="Vista inicial de las oportunidades abiertas."
              trigger={<Button>Explorar vacantes <ArrowRight aria-hidden="true" data-icon="inline-end" /></Button>}>
              <ExplorePreview />
              <Button asChild variant="secondary"><Link href={JOBS_PATH}>Abrir catálogo completo</Link></Button>
            </DashboardDialog>
            {student && completion?.missing.length ? (
              <DashboardDialog title="Completar perfil" description="Consulta qué falta y actualiza tu departamento y disponibilidad."
                trigger={<Button variant="outline" className="bg-white/95">Completar perfil</Button>}>
                <ul className="list-disc pl-5 text-sm text-uam-muted">{completion.missing.map((item) => <li key={item}>{item}</li>)}</ul>
                <ProfilePreferences profile={student} onSaved={setUpdatedProfile} />
                <Button asChild variant="secondary"><Link href={`${PROFILE_PATH}/completion`}>Ver completitud del perfil</Link></Button>
              </DashboardDialog>
            ) : <Button asChild variant="outline" className="bg-white/95"><Link href={PROFILE_PATH}>Mi perfil</Link></Button>}
          </div>
        </DashboardBanner>

        <section className={styles.opportunities} id="oportunidades" tabIndex={-1} aria-labelledby="titulo-oportunidades" data-dashboard-enter="2">
          <SectionHeading id="titulo-oportunidades" title="Oportunidades para ti"
            description="Vacantes recomendadas según tu perfil, carrera e intereses." href={recommendedHref} link="Ver todas las recomendaciones" />
          <Resource {...recommendations} title="las recomendaciones">
            {({ jobs }) => jobs.length > 0 ? (
              <RecommendedJobs jobs={jobs} savedChanges={savedChanges} onSaved={(job, after) => {
                setSavedChanges((previous) => ({ ...previous, [job.id]: { before: Boolean(job.saved), after } }));
                void saved.reload();
              }} />
            ) : (
              <div role="status" className={styles.smallEmpty}>
                <BriefcaseBusiness size={22} aria-hidden="true" />
                <h3>Aún no hay oportunidades recomendadas</h3>
                <p className={styles.muted}>Mientras tanto, puedes revisar las vacantes abiertas.</p>
                <DashboardLink href={JOBS_PATH}>Ver vacantes abiertas</DashboardLink>
              </div>
            )}
          </Resource>
        </section>

        <section className={styles.panel} id="guardadas" aria-labelledby="titulo-guardadas" data-dashboard-enter="3">
          <SectionHeading id="titulo-guardadas" title="Vacantes guardadas" icon={Bookmark}
            description="Retoma las oportunidades que te interesan." href={savedHref} link="Ver todas" />
          <Resource {...saved} title="las vacantes guardadas">
            {(entries) => <SavedJobsPanel entries={entries} />}
          </Resource>
        </section>
      </div>
      <div className={`${styles.stack} ${styles.studentSide}`}>
        <section className={styles.panel} id="progreso-perfil" tabIndex={-1} aria-labelledby="titulo-perfil" data-dashboard-enter="1">
          <div className={styles.progressHeading}>
            <h2 id="titulo-perfil">Perfil profesional</h2>
            {completion && <strong>{completion.percent}%</strong>}
          </div>
          <Resource {...profile} data={student} title="el perfil">
            {() => completion && profileItems && <>
              <progress className={styles.progress} value={completion.percent} max={100} aria-label="Completitud del perfil" />
              <ProfileChecklist items={profileItems} />
            </>}
          </Resource>
        </section>

        <section className={`${styles.metrics} ${styles.studentMetrics}`} id="resumen-oportunidades"
          aria-label="Resumen de oportunidades" data-dashboard-enter="2">
          <Metric label="Postulaciones" value={applications.data?.length} icon={ClipboardList} href={APPLICATIONS_PATH} action="Ver detalle" />
          <Metric label="Guardadas" accessibleLabel="Vacantes guardadas" value={savedCount} icon={Bookmark} href={savedHref} action="Ver guardadas" />
          <Metric label="Recomendadas" value={counts?.recommended} icon={Sparkles} href={recommendedHref} action="Ver vacantes" />
        </section>

        <section className={styles.panel} id="actividad" tabIndex={-1} aria-labelledby="titulo-actividad" data-dashboard-enter="3">
          <SectionHeading id="titulo-actividad" title="Actividad reciente" icon={Clock3} href={APPLICATIONS_PATH} link="Ver todo" />
          <Resource {...applications} title="las postulaciones">
            {(items) => <ApplicationPreview applications={items} saved={saved.data ?? []} />}
          </Resource>
        </section>
        <section className={styles.panel} aria-labelledby="titulo-pasos" data-dashboard-enter="3">
          <SectionHeading id="titulo-pasos" title="Próximos pasos" icon={Flag}
            description="Pon al día tu perfil para aprovechar mejor UAM Connect." />
          <Resource {...profile} data={student} title="los próximos pasos">
            {() => profileItems && <ProfileChecklist tasks items={[
              { ...profileItems[0], label: "Sube o actualiza tu CV" },
              { ...profileItems[2], label: "Agrega tu experiencia o proyectos" },
              { ...profileItems[3], label: "Define tus intereses profesionales" },
            ]} />}
          </Resource>
        </section>
      </div>
      <p className={styles.privateNote}><LockKeyhole size={15} aria-hidden="true" /> Tu CV es privado. Solo se comparte mediante una postulación y acceso autorizado.</p>
    </div>
  );
}

function Metric({ label, accessibleLabel = label, value, icon: Icon, href, action }: {
  label: string; accessibleLabel?: string; value?: number | null; icon: LucideIcon; href: string; action: string;
}) {
  return (
    <div className={`${styles.panel} ${styles.metric}`}>
      <span className={styles.iconTile}><Icon aria-hidden="true" /></span>
      <h2>{label}</h2>
      <strong aria-label={value == null ? `${accessibleLabel}: dato aún no disponible` : `${accessibleLabel}: ${value}`}>
        {value == null ? "—" : value}
      </strong>
      <DashboardLink href={href}>{action}</DashboardLink>
    </div>
  );
}

function DashboardLink({ href, children }: { href: string; children: string }) {
  return <Link href={href} className={styles.textLink}>{children}<ArrowRight aria-hidden="true" /></Link>;
}

function SectionHeading({ id, title, description, href, link, icon: Icon }: {
  id: string; title: string; description?: string; href?: string; link?: string; icon?: LucideIcon;
}) {
  return <div className={styles.sectionHeading}>
    <div>
      <h2 id={id}>{Icon && <Icon size={20} aria-hidden="true" />}{title}</h2>
      {description && <p className={styles.muted}>{description}</p>}
    </div>
    {href && link && <DashboardLink href={href}>{link}</DashboardLink>}
  </div>;
}

function getProfileItems(profile: ParticipantProfile) {
  const hasCv = profile.hasCv ?? Boolean(profile.cvUrl);
  return [
    { label: hasCv ? "CV (actualizado)" : "CV", done: hasCv, href: `${PROFILE_PATH}#cv` },
    { label: "Habilidades", done: profile.skills.some((skill) => skill.trim()), href: `${PROFILE_PATH}/edit` },
    { label: "Experiencia y proyectos", done: profile.experienceProjects.length > 0, href: `${PROFILE_PATH}/experience` },
    { label: "Intereses profesionales", done: Boolean(profile.preferredTracks?.length || profile.preferredModalities?.length), href: PROFESSIONAL_PREFERENCES_PATH },
  ] as const;
}

function ProfileChecklist({ items, tasks = false }: {
  items: readonly { label: string; done: boolean; href: string }[]; tasks?: boolean;
}) {
  return <ul className={styles.checklist}>
    {items.map(({ label, done, href }) => <li key={href}>
      <Link href={href}>
        <span className={styles.check} data-done={done} aria-hidden="true">{done && <Check />}</span>
        <span className={tasks && done ? styles.taskDone : undefined}>
          {label}<span className="sr-only">: {done ? "completado" : "pendiente"}</span>
        </span>
        <ChevronRight className={styles.rowChevron} aria-hidden="true" />
      </Link>
    </li>)}
  </ul>;
}
