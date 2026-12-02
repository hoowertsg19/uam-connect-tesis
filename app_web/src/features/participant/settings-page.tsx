"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Bell, BriefcaseBusiness, ChevronRight, FileText, LockKeyhole, LogOut, ShieldCheck, UserRound } from "lucide-react";
import { ParticipantContentLoading, ParticipantPageHeading } from "@/components/layout/participant-workspace";
import { Button } from "@/components/ui/button";
import { SharedReviewNotice } from "@/features/auth/components/shared-review-notice";
import { useSession } from "@/features/auth/context/session-provider";
import { useApiRequest } from "@/hooks/use-api-request";
import { normalizeApiError } from "@/lib/api";
import { Resource, ProfilePreferences } from "./dashboard-panels";
import { getParticipantProfile, type ParticipantProfile } from "./dashboard-api";
import { vacancyPanel, vacancyWorkspace } from "./job-catalog";
import {
  ACCOUNT_PATH, getNotificationPreferences, NOTIFICATIONS_PATH, NOTIFICATION_PREFERENCES_PATH,
  PROFESSIONAL_PREFERENCES_PATH, saveNotificationPreferences, SETTINGS_PATH, type NotificationPreferences,
} from "./notifications-api";
import { PROFILE_PATH } from "./student-profile-api";
import { useDashboardResource } from "./use-dashboard-resource";
import { cn } from "@/lib/utils";

type SettingsMode = "settings" | "professional" | "notifications" | "account";
const headings = {
  settings: "Configura tu experiencia", professional: "Tus preferencias profesionales",
  notifications: "Preferencias de notificación", account: "Seguridad y cuenta",
};
const descriptions = {
  settings: "Gestiona tus preferencias, notificaciones y ajustes de cuenta.",
  professional: "Define dónde, cómo y en qué áreas te interesa trabajar.",
  notifications: "Elige dónde recibir novedades sobre tus postulaciones.",
  account: "Consulta tu cuenta UAM y administra la sesión de esta pestaña.",
};
const sections = {
  settings: "settings", professional: "preferences", notifications: "notifications", account: "account",
} as const;
const actionClass = "justify-self-start sm:whitespace-normal";

export function ParticipantSettingsPage({ mode }: { mode: SettingsMode }) {
  const { user } = useSession();
  return (
    <div className={vacancyWorkspace}>
      <ParticipantPageHeading section={sections[mode]} title={headings[mode]} description={descriptions[mode]} />
      {mode === "settings" && (
        <>
          <SharedReviewNotice visible={Boolean(user?.sharedReviewAccount)} className="@3xl:max-w-3xl" />
          <SettingsLinks />
        </>
      )}
      {mode === "notifications" && <NotificationPreferenceResource key={user?.id} />}
      {mode === "professional" && <ProfessionalPreferenceResource key={user?.id} />}
      {mode === "account" && <AccountInformation />}
      {mode !== "settings" && <Button asChild variant="secondary" className={actionClass}><Link href={SETTINGS_PATH}>Volver a configuración</Link></Button>}
    </div>
  );
}

function SettingsLinks() {
  const links = [
    [PROFESSIONAL_PREFERENCES_PATH, "Preferencias profesionales", "Ajusta tus intereses, modalidades y disponibilidad.", BriefcaseBusiness],
    [NOTIFICATION_PREFERENCES_PATH, "Preferencias de notificación", "Elige cómo recibir actualizaciones de tus postulaciones.", Bell],
    [ACCOUNT_PATH, "Cuenta y seguridad", "Consulta tu información y administra tu sesión.", ShieldCheck],
  ] as const;
  return <nav className="campus-settings-list" aria-label="Opciones de configuración">
    {links.map(([href, label, description, Icon]) => (
      <Link key={href} href={href}>
        <span className="campus-module-icon"><Icon size={19} aria-hidden="true" /></span>
        <span><strong>{label}</strong><span>{description}</span></span>
        <ChevronRight size={18} aria-hidden="true" />
      </Link>
    ))}
  </nav>;
}

function NotificationPreferenceResource() {
  const resource = useDashboardResource(getNotificationPreferences);
  return <Resource {...resource} title="las preferencias de notificación"
    pending={<ParticipantContentLoading title="Cargando las preferencias de notificación" />}>
    {(initial) => <NotificationPreferenceForm initial={initial} />}
  </Resource>;
}

function NotificationPreferenceForm({ initial }: { initial: NotificationPreferences }) {
  const [base, setBase] = useState(initial);
  const [values, setValues] = useState(initial);
  const [notice, setNotice] = useState("");
  const [needsCheck, setNeedsCheck] = useState(false);
  const busy = useRef(false);
  const request = useApiRequest<NotificationPreferences>();
  const labels: Record<keyof NotificationPreferences, string> = {
    applicationUpdates: "Actualizaciones de mis postulaciones en el buzón",
    applicationEmail: "Actualizaciones de mis postulaciones por correo",
  };
  const keys = Object.keys(labels) as Array<keyof NotificationPreferences>;

  async function save(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (busy.current) return;
    busy.current = true;
    setNotice("");
    const changes = Object.fromEntries(keys.filter((key) => base[key] !== values[key]).map((key) => [key, values[key]]));
    const requested = { ...values };
    try {
      const result = await request.execute(async (signal) => {
        if (needsCheck) return getNotificationPreferences(signal);
        if (!Object.keys(changes).length) return base;
        try {
          return await saveNotificationPreferences(changes, signal);
        } catch (cause) {
          const error = normalizeApiError(cause);
          if (error.kind === "aborted" || error.status === 401 || error.status === 403 || error.status === 400) throw error;
          if (signal.aborted) throw error;
          setNeedsCheck(true);
          return getNotificationPreferences(signal);
        }
      });
      if (result) {
        setBase(result);
        setValues(result);
        setNeedsCheck(false);
        setNotice(keys.every((key) => requested[key] === result[key])
          ? "Preferencias guardadas. Se aplicarán a los próximos avisos."
          : "Se recuperaron las preferencias guardadas. Revisa las opciones antes de volver a guardar.");
      }
    } finally {
      busy.current = false;
    }
  }

  return <form onSubmit={(event) => void save(event)} className={cn(vacancyPanel, "grid min-w-0 gap-5 @3xl:max-w-3xl")}>
    <div className="grid gap-1">
      <h2 className="campus-section-title">Canales de notificación</h2>
      <p className="text-sm text-uam-muted">Estas opciones se aplican a los próximos avisos de tus postulaciones.</p>
    </div>
    <fieldset className="campus-preferences-list" disabled={request.loading || needsCheck}>
      <legend className="sr-only">Canales de avisos de postulaciones</legend>
      {keys.map((key) => <label key={key}>
        <input type="checkbox" checked={values[key]} onChange={(event) => { setValues({ ...values, [key]: event.target.checked }); setNotice(""); }}
          className="size-4 shrink-0 accent-primary" />
        <span className="min-w-0">{labels[key]}</span>
      </label>)}
    </fieldset>
    {request.error && <p role="alert" className="text-sm text-destructive">{request.error.message}</p>}
    {notice && <p role="status" className="text-sm text-uam-success">{notice}</p>}
    <div className="flex flex-wrap items-center gap-2">
      {needsCheck ? <Button loading={request.loading} className={actionClass} onClick={() => void save()}>Consultar preferencias guardadas</Button>
        : <Button type="submit" loading={request.loading} className={actionClass}>Guardar preferencias</Button>}
      <Button asChild variant="secondary" className={actionClass}><Link href={NOTIFICATIONS_PATH}>Volver a notificaciones</Link></Button>
    </div>
  </form>;
}

function ProfessionalPreferenceResource() {
  const resource = useDashboardResource(getParticipantProfile);
  return <Resource {...resource} title="las preferencias profesionales"
    pending={<ParticipantContentLoading title="Cargando las preferencias profesionales" />}>
    {(profile) => <ProfessionalPreferences initial={profile} />}
  </Resource>;
}

function ProfessionalPreferences({ initial }: { initial: ParticipantProfile }) {
  const [profile, setProfile] = useState(initial);
  return <section className={cn(vacancyPanel, "grid min-w-0 gap-4 @3xl:max-w-3xl")} aria-label="Preferencias profesionales">
    <h2 className="campus-section-title">Intereses y disponibilidad</h2>
    <ProfilePreferences expanded profile={profile} onSaved={setProfile} />
  </section>;
}

function AccountInformation() {
  const { user, signOut, isSigningOut } = useSession();
  return <div className="campus-two-column">
    <section className={cn(vacancyPanel, "grid min-w-0 content-start gap-4")} aria-labelledby="campus-account-heading">
      <div className="campus-section-toolbar">
        <div className="campus-label-icon"><UserRound aria-hidden="true" /><h2 id="campus-account-heading" className="campus-section-title">Mi cuenta</h2></div>
        <span className="campus-status">{user?.role === "ALUMNI" ? "Egresado UAM" : "Estudiante UAM"}</span>
      </div>
      <div className="grid min-w-0 gap-1 wrap-anywhere">
        <p className="text-xs font-medium text-uam-muted">Correo de la cuenta</p>
        <p className="text-sm font-semibold">{user?.email}</p>
      </div>
      <SharedReviewNotice visible={Boolean(user?.sharedReviewAccount)} />
      <div className="campus-info-note">
        <LockKeyhole aria-hidden="true" />
        <p>Tu sesión es privada en esta pestaña. Puedes cerrarla cuando termines de usar tu espacio.</p>
      </div>
      <Button variant="secondary" loading={isSigningOut} className={actionClass} onClick={() => void signOut("logged_out")}>
        {!isSigningOut && <LogOut aria-hidden="true" />} Cerrar sesión
      </Button>
    </section>
    <section className={cn(vacancyPanel, "grid content-start gap-3")} aria-labelledby="campus-documents-heading">
      <div className="campus-label-icon"><FileText aria-hidden="true" /><h2 id="campus-documents-heading" className="campus-section-title">Documentos protegidos</h2></div>
      <p className="text-sm text-uam-muted">Tu CV se consulta mediante acceso autorizado desde tu perfil y tus postulaciones.</p>
      <Button asChild variant="secondary" className={actionClass}><Link href={PROFILE_PATH}>Consultar mi perfil y CV</Link></Button>
      <Button asChild variant="ghost" className={actionClass}><Link href="/privacidad">Aviso de privacidad</Link></Button>
    </section>
  </div>;
}
