"use client";

import { APPLICATIONS_PATH } from "./applications-api";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ParticipantLayout } from "@/components/layout/participant-layout";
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
const destinations = { home: "/student-dashboard", jobs: JOBS_PATH, applications: APPLICATIONS_PATH, profile: PROFILE_PATH };
const panelGrid = "grid min-w-0 items-start gap-4 @3xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]";
const headings = {
  overview: "Tu historia profesional", edit: "Edita tu perfil profesional",
  completion: "Haz que tu perfil destaque", experience: "Tus proyectos y experiencia",
};

export function StudentProfilePage({ mode }: { mode: Mode }) {
  const { user, sessionEpoch } = useSession();
  return <ParticipantLayout destinations={destinations} activeItem="profile" section="Mi perfil">
    <div className={vacancyWorkspace}>
      <div className="hidden rounded-xl border-s-4 border-primary bg-secondary px-6 py-4 @3xl:block">
        <p className="text-xs font-semibold uppercase text-primary">Tu talento / Perfil profesional</p>
        <p className="mt-1 font-semibold">Haz visible lo que sabes hacer.</p>
      </div>
      {user && <ProfileResource key={`${user.id}:${sessionEpoch}`} mode={mode} />}
    </div>
  </ParticipantLayout>;
}

function ProfileResource({ mode }: { mode: Mode }) {
  const resource = useDashboardResource(loadStudentProfile);
  return <Resource {...resource} title="el perfil">
    {(profile) => <ProfileContent initial={profile} mode={mode} />}
  </Resource>;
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
    <header className="grid gap-2">
      <p className="text-xs font-semibold uppercase text-primary">Mi perfil / Desarrollo profesional</p>
      <h1 className="text-2xl font-bold @3xl:text-3xl">{title}</h1>
      {mode === "overview" && <p className="text-sm text-uam-muted">Consulta tu formación, experiencia, proyectos y CV.</p>}
    </header>
    {mode === "overview" && <>
      <section className={cn(vacancyPanel, "grid min-w-0 items-start gap-4 @2xl:grid-cols-[minmax(8rem,auto)_minmax(0,1fr)_auto]")}>
        {photo}
        <div className="grid min-w-0 gap-2">
          <h2 className="text-xl font-semibold">{profile.firstName} {profile.lastName}</h2>
          <p className="font-medium text-uam-muted">{profile.major}</p>
          {profile.experience && <p className="whitespace-pre-line text-sm text-uam-muted">{profile.experience}</p>}
        </div>
        <ProfileLink href={`${PROFILE_PATH}/edit`} primary>Editar perfil</ProfileLink>
      </section>
      <div className={panelGrid}>
        <div className={cn(vacancyPanel, "grid gap-5")}>
          <InstitutionalData profile={profile} />
          {profile.academicEnrollmentsEnabled === true && <AcademicEnrollments />}
          {profile.personalInformationEnabled === true && <PersonalInformation />}
          <section className="grid gap-2">
            <h2 className="text-lg font-semibold">Información profesional</h2>
            <dl className="grid gap-2 text-sm">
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
        <aside className={cn(vacancyPanel, "grid gap-4")}>
          {cv}
          <Completion profile={profile} />
          <ProfileLink href={`${PROFILE_PATH}/completion`} primary>Ver completitud del perfil</ProfileLink>
        </aside>
      </div>
      <WeeklySchedule />
    </>}
    {(mode === "edit" || mode === "completion") && <div className={panelGrid}>
      <section className={cn(vacancyPanel, "grid gap-4")}>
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
      {finding && !entry ? <EmptyState title="Registro no encontrado" description="Consulta la lista de tu perfil para elegir otro registro." />
        : entry || newEntry ? (
          <div className={cn(vacancyPanel, "max-w-3xl")}>
            <ProfileEntryEditor key={entry?.id ?? create} entry={entry} project={project} onSaved={onEntrySaved} />
          </div>
        ) : <>
          {notice && <p role="status" className="text-sm font-semibold text-primary">{notice}</p>}
          <div className="flex flex-wrap gap-2">
            <ProfileLink href={`${EXPERIENCE_PATH}?new=project`} primary>Agregar proyecto</ProfileLink>
            <ProfileLink href={`${EXPERIENCE_PATH}?new=work`}>Agregar experiencia</ProfileLink>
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
  return <section className="grid gap-2" aria-labelledby="institutional-data">
    <h2 id="institutional-data" className="text-lg font-semibold">Datos institucionales</h2>
    <p className="text-xs text-uam-muted">Solo lectura</p>
    <dl className="grid gap-3 text-sm @xl:grid-cols-2">
      {facts.map(([label, value]) => <div key={label}>
        <dt className="font-medium">{label}</dt><dd className="text-uam-muted">{value || "Sin especificar"}</dd>
      </div>)}
    </dl>
  </section>;
}

function Completion({ profile }: { profile: StudentProfile }) {
  const { percent, missing } = getProfileCompletion(profile);
  return <section className="grid gap-2">
    <h2 className="text-lg font-semibold">Completitud del perfil</h2>
    <p className="font-semibold text-primary">{percent} % completado</p>
    <div className="participant-profile__progress rounded-full border border-border">
      <progress aria-label="Completitud del perfil" max={100} value={percent} />
    </div>
    {missing.length ? <ul className="list-disc space-y-1 pl-4 text-sm text-uam-muted">{missing.map((label) => <li key={label}>{label}</li>)}</ul>
      : <p className="text-sm text-uam-muted">Tu perfil está completo.</p>}
  </section>;
}

function ProfileLink({ href, primary = false, children }: { href: string; primary?: boolean; children: React.ReactNode }) {
  return <Button asChild size="sm" variant={primary ? "primary" : "secondary"} className="justify-self-start sm:whitespace-normal">
    <Link href={href}>{children}</Link>
  </Button>;
}
