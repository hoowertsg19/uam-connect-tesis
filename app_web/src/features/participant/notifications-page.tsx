"use client";

import { useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ParticipantLayout } from "@/components/layout/participant-layout";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { Button } from "@/components/ui/button";
import { useApiRequest } from "@/hooks/use-api-request";
import { ApiError } from "@/lib/api";
import { tabSessionStore } from "@/lib/auth/tab-session-store";
import { cn } from "@/lib/utils";
import { vacancyDestinations, vacancyPanel, vacancyWorkspace } from "./job-catalog";
import { dateLabel } from "./job-catalog-api";
import { NOTIFICATION_PREFERENCES_PATH, notificationDestination, resolveNotification, type ParticipantNotification } from "./notifications-api";
import { useParticipantNotifications } from "./notifications-provider";

export function ParticipantNotificationsPage() {
  const resource = useParticipantNotifications();
  const action = useApiRequest<true>();
  const router = useRouter();
  const busy = useRef(false);

  async function open(item: ParticipantNotification) {
    if (busy.current || !resource || resource.loading) return;
    busy.current = true;
    const token = tabSessionStore.read();
    try {
      await action.execute(async (signal) => {
        const { href, notification } = await resolveNotification(item.id, signal);
        if (signal.aborted || token !== tabSessionStore.read()) return true;
        if (notification.isRead) await resource.refresh();
        else if (!await resource.read(item.id)) {
          throw new ApiError({ kind: "network", message: "No se confirmó la lectura. Actualiza el buzón antes de abrir el aviso." });
        }
        if (!signal.aborted && token === tabSessionStore.read()) router.push(href);
        return true;
      });
    } finally {
      busy.current = false;
    }
  }

  async function mark(id?: string) {
    if (!resource || resource.loading || action.loading) return;
    const token = tabSessionStore.read();
    await resource.read(id);
    if (token !== tabSessionStore.read()) return;
    window.requestAnimationFrame(() => {
      const heading = id && document.getElementById(`notification-${encodeURIComponent(id)}`);
      (heading || document.getElementById("notification-inbox-title"))?.focus();
    });
  }

  return <ParticipantLayout destinations={vacancyDestinations} activeItem="notifications" section="Notificaciones">
    <div className={vacancyWorkspace}>
      <div className="hidden gap-1 rounded-xl border-l-4 border-uam-brand bg-uam-deep-dark px-6 py-4 text-white @3xl:grid">
        <span className="text-xs font-semibold uppercase text-uam-tint">Tu espacio / Notificaciones</span>
        <p className="font-semibold">No pierdas de vista tu siguiente paso.</p>
      </div>
      <header className="grid min-w-0 gap-2">
        <p className="text-xs font-semibold uppercase text-primary">Mi espacio / Notificaciones</p>
        <h1 id="notification-inbox-title" tabIndex={-1} className="text-2xl font-semibold @xl:text-[2rem]">Tus notificaciones</h1>
        <p className="text-sm text-uam-muted">Mantente al tanto de tus postulaciones y oportunidades.</p>
      </header>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" loading={resource?.loading} disabled={action.loading} onClick={() => void resource?.refresh()}>Actualizar notificaciones</Button>
        {resource?.inbox && <p className="text-sm text-uam-muted" role="status">{resource.inbox.unreadCount} sin leer</p>}
        {Boolean(resource?.inbox?.unreadCount) && <Button variant="secondary" size="sm" disabled={resource?.loading || action.loading} onClick={() => void mark()}>Marcar todas como leídas</Button>}
      </div>
      <section className="grid min-w-0 gap-3" aria-label="Buzón de notificaciones" aria-busy={resource?.loading}>
        {resource?.error ? <ErrorState title="No se pudo actualizar el buzón" description={resource.error.message} onRetry={() => void resource.refresh()} />
          : !resource?.inbox ? <LoadingState title="Cargando tus notificaciones" rows={3} />
          : resource.inbox.notifications.length ? <ul className={cn(vacancyPanel, "grid gap-3")}>
            {resource.inbox.notifications.map((item) => {
              const destination = notificationDestination(item);
              const date = dateLabel(item.createdAt);
              const label = item.type === "APPLICATION_STATUS" ? "Tu postulación tiene una actualización"
                : item.type === "COMPANY_NEW_JOB" ? "Nueva oportunidad de una empresa que sigues" : "Aviso de UAM Connect";
              return <li key={item.id} className={cn("grid min-w-0 gap-3 rounded-lg p-4 @2xl:grid-cols-[minmax(0,1fr)_auto]", !item.isRead && "bg-secondary")}>
                <div className="grid min-w-0 gap-2 wrap-anywhere">
                  <h2 id={`notification-${encodeURIComponent(item.id)}`} tabIndex={-1} className="font-semibold">{label}</h2>
                  <p className="whitespace-pre-wrap text-sm text-uam-muted">{item.message}</p>
                  {date && item.createdAt && <time dateTime={item.createdAt} className="text-xs text-uam-muted">{date}</time>}
                </div>
                <p className="text-xs font-medium text-primary">{item.isRead ? "Leída" : "No leída"}</p>
                <div className="flex min-w-0 flex-wrap gap-2 @2xl:col-span-full">
                  {destination && <Button size="sm" loading={action.loading} disabled={resource.loading} onClick={() => void open(item)}>
                    {item.type === "APPLICATION_STATUS" ? "Ver postulación" : "Ver vacante"}
                  </Button>}
                  {!item.isRead && <Button variant="secondary" size="sm" disabled={resource.loading || action.loading} onClick={() => void mark(item.id)}
                    aria-label={`Marcar como leída: ${item.message}`}>Marcar como leída</Button>}
                </div>
              </li>;
            })}
          </ul> : <EmptyState title="Tu buzón está al día" description="Aquí aparecerán tus avisos cuando haya novedades." />}
      </section>
      {action.error && <p role="alert" className="text-sm text-destructive">{action.error.message}</p>}
      {resource?.notice && <p role="status" className="text-sm text-uam-muted">{resource.notice}</p>}
      <Button asChild variant="secondary" className="justify-self-start sm:whitespace-normal">
        <Link href={NOTIFICATION_PREFERENCES_PATH}>Preferencias de notificaciones</Link>
      </Button>
    </div>
  </ParticipantLayout>;
}
