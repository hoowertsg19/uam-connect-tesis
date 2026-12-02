"use client";

import { useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck, RefreshCw, Settings } from "lucide-react";
import { ParticipantContentLoading, ParticipantPageHeading } from "@/components/layout/participant-workspace";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { Button } from "@/components/ui/button";
import { useApiRequest } from "@/hooks/use-api-request";
import { ApiError } from "@/lib/api";
import { tabSessionStore } from "@/lib/auth/tab-session-store";
import { cn } from "@/lib/utils";
import { vacancyPanel, vacancyWorkspace } from "./job-catalog";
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

  return (
    <div className={vacancyWorkspace}>
      <ParticipantPageHeading section="notifications" title="Tus notificaciones" headingId="notification-inbox-title"
        description="Mantente al tanto de tus postulaciones y de las empresas que sigues."
        actions={<Button asChild variant="secondary" size="sm">
          <Link href={NOTIFICATION_PREFERENCES_PATH}><Settings aria-hidden="true" /> Preferencias de notificaciones</Link>
        </Button>} />
      <section className={cn(vacancyPanel, "grid min-w-0 gap-3")} aria-labelledby="inbox-heading" aria-busy={resource?.loading}>
        <div className="campus-section-toolbar">
          <div>
            <h2 id="inbox-heading" className="campus-section-title">Buzón de notificaciones</h2>
            {resource?.inbox && <p className="campus-section-count" role="status">{resource.inbox.unreadCount} sin leer</p>}
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" loading={resource?.loading} disabled={action.loading} onClick={() => void resource?.refresh()}>
              {!resource?.loading && <RefreshCw aria-hidden="true" />} Actualizar notificaciones
            </Button>
            {Boolean(resource?.inbox?.unreadCount) && <Button variant="secondary" size="sm" disabled={resource?.loading || action.loading} onClick={() => void mark()}>
              <CheckCheck aria-hidden="true" /> Marcar todas como leídas
            </Button>}
          </div>
        </div>
        {resource?.error ? <ErrorState title="No se pudo actualizar el buzón" description={resource.error.message} onRetry={() => void resource.refresh()} />
          : !resource?.inbox ? <ParticipantContentLoading title="Cargando tus notificaciones" />
          : resource.inbox.notifications.length ? <ul className="campus-inbox-list">
            {resource.inbox.notifications.map((item) => {
              const destination = notificationDestination(item);
              const date = dateLabel(item.createdAt);
              const label = item.type === "APPLICATION_STATUS" ? "Tu postulación tiene una actualización"
                : item.type === "COMPANY_NEW_JOB" ? "Nueva oportunidad de una empresa que sigues" : "Aviso de UAM Connect";
              return <li key={item.id} className="campus-inbox-item" data-unread={!item.isRead || undefined}>
                <span className="campus-module-icon" aria-hidden="true"><Bell size={18} /></span>
                <div className="grid min-w-0 gap-2 wrap-anywhere">
                  <h3 id={`notification-${encodeURIComponent(item.id)}`} tabIndex={-1} className="font-semibold">{label}</h3>
                  <p className="whitespace-pre-wrap text-sm text-uam-muted">{item.message}</p>
                  {date && item.createdAt && <time dateTime={item.createdAt} className="text-xs text-uam-muted">{date}</time>}
                </div>
                <p className={cn("campus-status", item.isRead && "campus-status--muted")}>{item.isRead ? "Leída" : "No leída"}</p>
                <div className="campus-inbox-actions flex min-w-0 flex-wrap gap-2">
                  {destination && <Button size="sm" loading={action.loading} disabled={resource.loading} onClick={() => void open(item)}>
                    {item.type === "APPLICATION_STATUS" ? "Ver postulación" : "Ver vacante"}
                  </Button>}
                  {!item.isRead && <Button variant="secondary" size="sm" disabled={resource.loading || action.loading} onClick={() => void mark(item.id)}
                    aria-label={`Marcar como leída: ${item.message}`}>Marcar como leída</Button>}
                </div>
              </li>;
            })}
          </ul> : <EmptyState className="campus-section-empty campus-notice-empty" title="Tu buzón está al día" description="Aquí aparecerán tus avisos cuando haya novedades."
            icon={<Image src="/assets/participant/jaguar-avisos.webp" alt="" width={320} height={308}
              unoptimized className="campus-empty-illustration" />} />}
      </section>
      {action.error && <p role="alert" className="text-sm text-destructive">{action.error.message}</p>}
      {resource?.notice && <p role="status" className="text-sm text-uam-muted">{resource.notice}</p>}
    </div>
  );
}
