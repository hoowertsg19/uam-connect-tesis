"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { ParticipantLayout } from "@/components/layout/participant-layout";
import { Button } from "@/components/ui/button";
import { useSession } from "@/features/auth/context/session-provider";
import { useApiRequest } from "@/hooks/use-api-request";
import { normalizeApiError } from "@/lib/api";
import { Resource, ProfilePreferences } from "./dashboard-panels";
import { getParticipantProfile, type ParticipantProfile } from "./dashboard-api";
import { vacancyDestinations, vacancyPanel, vacancyWorkspace } from "./job-catalog";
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
const actionClass = "justify-self-start sm:whitespace-normal";

export function ParticipantSettingsPage({ mode }: { mode: SettingsMode }) {
  const { user } = useSession();
  return <ParticipantLayout destinations={vacancyDestinations} activeItem="settings" section="Configuración">
    <div className={vacancyWorkspace}>
      <div className="hidden gap-1 rounded-xl border-l-4 border-primary bg-secondary px-6 py-4 @3xl:grid">
        <p className="text-xs font-semibold uppercase text-primary">Tu cuenta / Seguridad y preferencias</p>
        <p className="font-semibold">Tu experiencia, siempre bajo tu control.</p>
      </div>
      <header className="grid gap-2">
        <p className="text-xs font-semibold uppercase text-primary">Mi espacio / Configuración</p>
        <h1 className="text-2xl font-semibold @xl:text-[2rem]">{headings[mode]}</h1>
        {mode === "settings" && <p className="text-sm text-uam-muted">Gestiona tus preferencias, notificaciones y ajustes de cuenta.</p>}
      </header>
      {mode === "settings" && <SettingsLinks />}
      {mode === "notifications" && <NotificationPreferenceResource key={user?.id} />}
      {mode === "professional" && <ProfessionalPreferenceResource key={user?.id} />}
      {mode === "account" && <AccountInformation />}
      {mode !== "settings" && <Button asChild variant="secondary" className={actionClass}><Link href={SETTINGS_PATH}>Volver a configuración</Link></Button>}
    </div>
  </ParticipantLayout>;
}

function SettingsLinks() {
  const links = [
    [PROFESSIONAL_PREFERENCES_PATH, "Preferencias profesionales", "Ajusta tus intereses, modalidades y disponibilidad."],
    [NOTIFICATION_PREFERENCES_PATH, "Preferencias de notificación", "Elige cómo recibir actualizaciones de tus postulaciones."],
    [ACCOUNT_PATH, "Cuenta y seguridad", "Consulta tu información y administra tu sesión."],
  ];
  return <div className="grid min-w-0 gap-4">
    {links.map(([href = "", label, description]) => <section key={href} className={cn(vacancyPanel, "grid min-w-0 items-center gap-4 @2xl:grid-cols-[minmax(0,1fr)_auto]")}>
      <div className="grid gap-2"><h2 className="font-semibold">{label}</h2><p className="text-sm text-uam-muted">{description}</p></div>
      <Button asChild variant="link" className={actionClass}><Link href={href} aria-label={`Abrir ${label?.toLowerCase()}`}>Abrir <span aria-hidden="true">→</span></Link></Button>
    </section>)}
  </div>;
}

function NotificationPreferenceResource() {
  const resource = useDashboardResource(getNotificationPreferences);
  return <Resource {...resource} title="las preferencias de notificación">{(initial) => <NotificationPreferenceForm initial={initial} />}</Resource>;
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
    <p className="text-sm text-uam-muted">Estas opciones se aplican a los próximos avisos de tus postulaciones.</p>
    <fieldset className="grid min-w-0 gap-4" disabled={request.loading || needsCheck}>
      <legend className="sr-only">Canales de avisos de postulaciones</legend>
      {keys.map((key) => <label key={key} className="flex min-h-11 items-start gap-3 text-sm">
        <input type="checkbox" checked={values[key]} onChange={(event) => { setValues({ ...values, [key]: event.target.checked }); setNotice(""); }}
          className="mt-1 size-4 shrink-0 accent-primary" />
        <span className="min-w-0">{labels[key]}</span>
      </label>)}
    </fieldset>
    {request.error && <p role="alert" className="text-sm text-destructive">{request.error.message}</p>}
    {notice && <p role="status" className="text-sm text-uam-success">{notice}</p>}
    {needsCheck ? <Button loading={request.loading} className={actionClass} onClick={() => void save()}>Consultar preferencias guardadas</Button>
      : <Button type="submit" loading={request.loading} className={actionClass}>Guardar preferencias</Button>}
    <Button asChild variant="secondary" className={actionClass}><Link href={NOTIFICATIONS_PATH}>Volver a notificaciones</Link></Button>
  </form>;
}

function ProfessionalPreferenceResource() {
  const resource = useDashboardResource(getParticipantProfile);
  return <Resource {...resource} title="las preferencias profesionales">{(profile) => <ProfessionalPreferences initial={profile} />}</Resource>;
}

function ProfessionalPreferences({ initial }: { initial: ParticipantProfile }) {
  const [profile, setProfile] = useState(initial);
  return <section className={cn(vacancyPanel, "grid min-w-0 gap-4 @3xl:max-w-3xl")} aria-label="Preferencias profesionales">
    <p className="text-sm text-uam-muted">Personaliza los intereses que acompañan tu búsqueda.</p>
    <ProfilePreferences expanded profile={profile} onSaved={setProfile} />
  </section>;
}

function AccountInformation() {
  const { user, signOut, isSigningOut } = useSession();
  return <section className={cn(vacancyPanel, "grid min-w-0 justify-items-start gap-5 @3xl:max-w-3xl")} aria-label="Mi cuenta">
    <div className="grid min-w-0 gap-2 wrap-anywhere">
      <h2 className="font-semibold">Mi cuenta</h2>
      <p className="text-sm">{user?.email}</p>
      <p className="text-sm text-uam-muted">{user?.role === "ALUMNI" ? "Egresado UAM" : "Estudiante UAM"}</p>
    </div>
    <div className="grid gap-2">
      <h2 className="font-semibold">Sesión privada por pestaña</h2>
      <p className="text-sm text-uam-muted">Puedes cerrar esta sesión cuando termines de usar tu espacio.</p>
    </div>
    <div className="grid gap-2">
      <h2 className="font-semibold">Documentos protegidos</h2>
      <p className="text-sm text-uam-muted">Tu CV se consulta mediante acceso autorizado desde tu perfil y tus postulaciones.</p>
    </div>
    <Button asChild variant="secondary" className={actionClass}><Link href={PROFILE_PATH}>Consultar mi perfil y CV</Link></Button>
    <Button asChild variant="secondary" className={actionClass}><Link href="/privacidad">Aviso de privacidad</Link></Button>
    <Button variant="secondary" loading={isSigningOut} className={actionClass} onClick={() => void signOut("logged_out")}>Cerrar sesión</Button>
  </section>;
}
