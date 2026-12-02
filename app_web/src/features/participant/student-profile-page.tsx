"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { BriefcaseBusiness, GraduationCap, LockKeyhole, PencilLine, Plus } from "lucide-react";
import { ParticipantContentLoading, ParticipantPageHeading } from "@/components/layout/participant-workspace";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { useSession } from "@/features/auth/context/session-provider";
import { cn } from "@/lib/utils";
import { Resource } from "./dashboard-panels";
import { JOBS_PATH } from "./job-catalog-api";
import { vacancyPanel, vacancyWorkspace } from "./job-catalog";
import { getProfileCompletion } from "./profile-completion";
import { loadStudentProfile, PROFILE_PATH, type ProfileEntry, type StudentProfile } from "./student-profile-api";
import { ProfileEditor } from "./student-profile-edit";
import { EXPERIENCE_PATH, ProfileEntries, ProfileEntryEditor } from "./student-profile-entries";
import { PrivateCv, ProfilePhoto } from "./student-profile-files";
import { useDashboardResource } from "./use-dashboard-resource";
import { AcademicEnrollments } from "./academic-enrollments";
import { WeeklySchedule } from "./weekly-schedule";
import { PersonalInformation } from "./personal-information";

type Mode = "overview" | "completion" | "edit" | "experience";
const panelGrid = "grid min-w-0 items-start gap-4 @3xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]";
const headings = {
  overview: "Tu historia profesional", edit: "Edita tu perfil profesional",
  completion: "Haz que tu perfil destaque", experience: "Tus proyectos y experiencia",
};
const profileDescriptions = {
  overview: "Consulta tu formación, experiencia, proyectos y CV.",
  edit: "Actualiza la información profesional que acompaña tus postulaciones.",
  completion: "Revisa qué información puedes agregar a tu perfil.",
  experience: "Organiza los registros que muestran tus proyectos y experiencia.",
};

export function StudentProfilePage({ mode }: { mode: Mode }) {
  const { user, sessionEpoch } = useSession();
  return (
    <div className={vacancyWorkspace}>
      {user && <ProfileResource key={`${user.id}:${sessionEpoch}`} mode={mode} />}
    </div>
  );
}

function ProfileResource({ mode }: { mode: Mode }) {
  const resource = useDashboardResource(loadStudentProfile);
  return <>
    {(resource.error || !resource.data) && <ParticipantPageHeading section="profile" title={headings[mode]}
      description={profileDescriptions[mode]} pending={!resource.error} />}
    <Resource {...resource} title="el perfil" pending={<ParticipantContentLoading title="Cargando el perfil" />}>
      {(profile) => <ProfileContent initial={profile} mode={mode} />}
    </Resource>
  </>;
}

function ProfileContent({ initial, mode }: { initial: StudentProfile; mode: Mode }) {
  const router = useRouter();
  const search = useSearchParams();
  const [profile, setProfile] = useState(initial);
  const [notice, setNotice] = useState("");
  const entryId = search.get("entry");
  const create = search.get("new");
  const finding = mode === "experience" && Boolean(entryId);
  const entry = finding ? profile.experienceProjects.find(({ id }) => id === entryId) : undefined;
  const project = create === "project";
  const newEntry = mode === "experience" && (project || create === "work");
  const title = entry ? "Edita tu experiencia o proyecto"
    : newEntry ? project ? "Agrega un proyecto" : "Agrega una experiencia" : headings[mode];
  const photo = <ProfilePhoto url={profile.profilePictureUrl} onPhoto={(url) => setProfile((value) => ({ ...value, profilePictureUrl: url }))} />;
  const cv = <PrivateCv profile={profile} onCv={(updated) => setProfile((value) => ({ ...value, hasCv: updated.hasCv, cvDocument: updated.cvDocument, currentCvDocumentId: updated.currentCvDocumentId }))} />;

  function onEntrySaved(saved: ProfileEntry) {
    setProfile((value) => ({ ...value, experienceProjects: entry
      ? value.experienceProjects.map((current) => current.id === saved.id ? saved : current)
      : [...value.experienceProjects, saved] }));
    setNotice("Registro guardado correctamente.");
    router.replace(EXPERIENCE_PATH);
  }

  return <>
    <ParticipantPageHeading section="profile" title={title} description={profileDescriptions[mode]}
      actions={mode === "overview" && <ProfileLink href={`${PROFILE_PATH}/edit`} primary>
        <PencilLine aria-hidden="true" /> Editar perfil
      </ProfileLink>} />
    {mode === "overview" && <>
      <section className={cn(vacancyPanel, "campus-profile-intro")}>
        {photo}
        <div className="grid min-w-0 gap-2">
          <h2 className="text-xl font-semibold text-uam-deep-dark">{profile.firstName} {profile.lastName}</h2>
          <p className="font-medium text-uam-muted">{profile.major}</p>
          {profile.experience && <p className="whitespace-pre-line text-sm text-uam-muted">{profile.experience}</p>}
        </div>
      </section>
      <div className={panelGrid}>
        <div className={cn(vacancyPanel, "campus-profile-data grid gap-5")}>
          <InstitutionalData profile={profile} />
          {profile.academicEnrollmentsEnabled === true && <AcademicEnrollments />}
          {profile.personalInformationEnabled === true && <PersonalInformation />}
          <section className="grid gap-2">
            <div className="campus-label-icon"><BriefcaseBusiness aria-hidden="true" /><h2 className="campus-section-title">Información profesional</h2></div>
            <dl className="campus-facts">
              <div><dt className="font-medium">Departamento</dt><dd className="text-uam-muted">{profile.preferredCity || "Sin especificar"}</dd></div>
              <div><dt className="font-medium">Disponibilidad</dt><dd className="text-uam-muted">{profile.availability || "Sin especificar"}</dd></div>
              <div><dt className="font-medium">Habilidades</dt><dd className="text-uam-muted">{profile.skills.join(" · ") || "Sin especificar"}</dd></div>
              <div><dt className="font-medium">Idiomas</dt><dd className="text-uam-muted">{profile.languages.map((item) => `${item.label ?? item.language} · ${item.levelLabel ?? item.level}`).join(", ") || "Sin especificar"}</dd></div>
            </dl>
          </section>
          <section className="grid gap-2">
            <h2 className="text-lg font-semibold">Experiencia y proyectos</h2>
            {profile.experienceProjects.length > 0
              ? <ul className="list-disc space-y-1 pl-4 text-sm text-uam-muted">{profile.experienceProjects.map(({ id, title }) => <li key={id}>{title}</li>)}</ul>
              : <p className="text-sm text-uam-muted">Aún no tienes registros.</p>}
            <ProfileLink href={EXPERIENCE_PATH}>Gestionar proyectos y experiencia</ProfileLink>
          </section>
        </div>
        <aside className={cn(vacancyPanel, "campus-profile-side grid gap-4")}>
          {cv}
          <Completion profile={profile} />
          <ProfileLink href={`${PROFILE_PATH}/completion`} primary>Ver completitud del perfil</ProfileLink>
        </aside>
      </div>
      <WeeklySchedule />
    </>}
    {(mode === "edit" || mode === "completion") && <div className={panelGrid}>
      <section className={cn(vacancyPanel, "campus-profile-data grid gap-4")}>
        {mode === "edit" ? <InstitutionalData profile={profile} /> : <Completion profile={profile} />}
        <h2 className="text-lg font-semibold">Información editable</h2>
        <ProfileEditor profile={profile} onSaved={setProfile} />
        {mode === "edit" && profile.personalInformationEnabled === true && <PersonalInformation />}
      </section>
      <aside className={cn(vacancyPanel, "grid gap-4")}>
        {photo}
        {cv}
        <ProfileLink href={EXPERIENCE_PATH}>Gestionar proyectos y experiencia</ProfileLink>
      </aside>
    </div>}
    {mode === "experience" && <>
      {finding && !entry ? <EmptyState className="campus-section-empty" title="Registro no encontrado" description="Consulta la lista de tu perfil para elegir otro registro." />
        : entry || newEntry ? (
          <div className={cn(vacancyPanel, "max-w-3xl")}>
            <ProfileEntryEditor key={entry?.id ?? create} entry={entry} project={project} onSaved={onEntrySaved} />
          </div>
        ) : <>
          {notice && <p role="status" className="text-sm font-semibold text-primary">{notice}</p>}
          <div className="flex flex-wrap gap-2">
            <ProfileLink href={`${EXPERIENCE_PATH}?new=project`} primary><Plus aria-hidden="true" /> Agregar proyecto</ProfileLink>
            <ProfileLink href={`${EXPERIENCE_PATH}?new=work`}><Plus aria-hidden="true" /> Agregar experiencia</ProfileLink>
          </div>
          <ProfileEntries entries={profile.experienceProjects} onRemove={(id) => {
            setProfile((value) => ({ ...value, experienceProjects: value.experienceProjects.filter((entry) => entry.id !== id) }));
            setNotice("Registro eliminado correctamente.");
          }} />
        </>}
      {finding && !entry && <ProfileLink href={EXPERIENCE_PATH}>Volver a experiencia y proyectos</ProfileLink>}
    </>}
    {mode !== "overview" && <ProfileLink href={PROFILE_PATH}>Volver al perfil</ProfileLink>}
    {mode === "overview" && <ProfileLink href={JOBS_PATH}>Explorar vacantes</ProfileLink>}
  </>;
}

function InstitutionalData({ profile }: { profile: StudentProfile }) {
  const facts = [
    ["Nombre", `${profile.firstName} ${profile.lastName}`], ["CIF", profile.cif], ["Correo", profile.email],
    ["Vínculo", profile.role === "ALUMNI" ? "Egresado UAM" : "Estudiante UAM"],
    ["Carrera", profile.major], ["Año de graduación", profile.graduationYear],
  ];
  return <section className="grid gap-3" aria-labelledby="institutional-data">
    <div className="campus-section-toolbar">
      <div className="campus-label-icon"><GraduationCap aria-hidden="true" /><h2 id="institutional-data" className="campus-section-title">Datos institucionales</h2></div>
      <p className="campus-status campus-status--muted inline-flex items-center gap-1"><LockKeyhole size={13} aria-hidden="true" /> Solo lectura</p>
    </div>
    <dl className="campus-facts">
      {facts.map(([label, value]) => <div key={label}>
        <dt className="font-medium">{label}</dt><dd className="text-uam-muted">{value || "Sin especificar"}</dd>
      </div>)}
    </dl>
  </section>;
}

function Completion({ profile }: { profile: StudentProfile }) {
  const { percent, missing } = getProfileCompletion(profile);
  return <section className="campus-profile-completion">
    <div className="campus-section-toolbar">
      <h2 className="campus-section-title">Completitud del perfil</h2>
      <p className="campus-status">{percent} % completado</p>
    </div>
    <div className="participant-profile__progress rounded-full border border-border">
      <progress aria-label="Completitud del perfil" max={100} value={percent} />
    </div>
    {missing.length ? <ul className="campus-completion-list">{missing.map((label) => <li key={label}>{label}</li>)}</ul>
      : <p className="text-sm text-uam-muted">Tu perfil está completo.</p>}
  </section>;
}

function ProfileLink({ href, primary = false, children }: { href: string; primary?: boolean; children: React.ReactNode }) {
  return <Button asChild size="sm" variant={primary ? "primary" : "secondary"} className="justify-self-start sm:whitespace-normal">
    <Link href={href}>{children}</Link>
  </Button>;
}
