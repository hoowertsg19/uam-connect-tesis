"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, Check, CheckCheck, ExternalLink, RefreshCw } from "lucide-react";

import { CompanyLayout } from "@/components/layout/company-layout";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { normalizeApiError } from "@/lib/api";

import {
  resolveCompanyNotificationDestination,
  resolveCompanyNotificationHref,
  type CompanyNotification,
} from "./notifications-api";
import { useCompanyNotifications } from "./notifications-provider";
import { useCompanySessionGuard } from "./session-guard";
import { formatCompanyDateTime } from "./status-labels";

type InboxFilter = "all" | "unread" | "read";

export function CompanyNotificationsPage() {
  const router = useRouter();
  const guard = useCompanySessionGuard();
  const notifications = useCompanyNotifications();
  const [filter, setFilter] = useState<InboxFilter>("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);

  const inbox = notifications?.inbox ?? null;
  const allItems = inbox?.notifications ?? [];
  const filteredItems = allItems.filter((item) => {
    if (filter === "unread") return !item.isRead;
    if (filter === "read") return item.isRead;
    return true;
  });

  const handleMarkOne = async (id: string) => {
    if (!notifications || busyId) return;
    setBusyId(id);
    setOpenError(null);
    try {
      await notifications.markRead(id);
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAll = async () => {
    if (!notifications || busyId) return;
    setBusyId("all");
    setOpenError(null);
    try {
      await notifications.markRead();
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenDestination = async (item: CompanyNotification) => {
    if (!notifications || busyId) return;
    const snapshot = guard.capture();
    if (!snapshot) return;
    setBusyId(item.id);
    setOpenError(null);
    const controller = new AbortController();
    try {
      const resolved = await resolveCompanyNotificationDestination(item.id, controller.signal);
      if (!guard.isActive(snapshot)) return;
      if (!item.isRead) {
        const confirmed = await notifications.markRead(item.id);
        if (!guard.isActive(snapshot)) return;
        if (!confirmed) {
          setOpenError(
            "No pudimos confirmar la lectura del aviso en el servidor. Intenta nuevamente.",
          );
          return;
        }
      }
      if (!guard.isActive(snapshot)) return;
      router.push(resolved.href);
    } catch (cause) {
      if (!guard.isActive(snapshot)) return;
      const normalized = normalizeApiError(cause);
      if (!normalized.isAborted) setOpenError(normalized.message);
    } finally {
      if (guard.isActive(snapshot)) setBusyId(null);
    }
  };

  return (
    <CompanyLayout activeItem="notifications" section="Notificaciones">
      <div className="company-workspace">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid gap-1">
            <p className="text-xs font-semibold text-primary uppercase">
              Espacio empresa / Notificaciones
            </p>
            <h1 className="text-2xl font-bold text-[#073F4B] sm:text-3xl">
              Buzón de notificaciones
            </h1>
            <p className="text-sm text-uam-muted">
              {inbox
                ? `${inbox.unreadCount} sin leer · ${allItems.length} aviso(s) en total.`
                : "Revisa novedades de tus vacantes y nuevas postulaciones."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={notifications?.loading}
              onClick={() => void notifications?.refresh()}
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              Actualizar
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={busyId === "all"}
              disabled={!inbox || inbox.unreadCount === 0 || Boolean(busyId) || notifications?.loading}
              onClick={() => void handleMarkAll()}
            >
              <CheckCheck className="size-4" aria-hidden="true" />
              Marcar todas como leídas
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/company-settings">Preferencias</Link>
            </Button>
          </div>
        </header>

        <section className="company-panel grid gap-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar notificaciones">
            {(
              [
                ["all", "Todas"],
                ["unread", "Sin leer"],
                ["read", "Leídas"],
              ] as Array<[InboxFilter, string]>
            ).map(([key, label]) => (
              <Button
                key={key}
                type="button"
                size="sm"
                variant={filter === key ? "primary" : "outline"}
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
              >
                {label}
              </Button>
            ))}
          </div>

          {notifications?.notice && (
            <p role="status" aria-live="polite" className="text-sm text-uam-success">
              {notifications.notice}
            </p>
          )}
          {openError && (
            <p role="alert" className="text-sm text-destructive">
              {openError}
            </p>
          )}

          {notifications?.loading && !inbox ? (
            <LoadingState title="Cargando avisos empresariales..." />
          ) : notifications?.error && !inbox ? (
            <ErrorState
              title="No pudimos cargar tus notificaciones"
              description={notifications.error.message}
              onRetry={() => void notifications.refresh()}
            />
          ) : filteredItems.length === 0 ? (
            <EmptyState
              title="Tu buzón empresarial está al día"
              description="No hay notificaciones pendientes para el filtro seleccionado."
            />
          ) : (
            <ul className="divide-y divide-[#DCE9EB]">
              {filteredItems.map((item) => {
                const potentialHref = resolveCompanyNotificationHref(item);
                const busy = busyId === item.id;
                return (
                  <li
                    key={item.id}
                    id={`company-notification-${item.id}`}
                    className="flex flex-wrap items-start justify-between gap-3 py-3.5"
                  >
                    <div className="min-w-0 flex-1 grid gap-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Bell
                          className={item.isRead ? "size-4 text-uam-muted" : "size-4 text-primary"}
                          aria-hidden="true"
                        />
                        <Badge variant={item.isRead ? "neutral" : "brand"}>
                          {item.isRead ? "Leída" : "Nueva"}
                        </Badge>
                        {item.createdAt && (
                          <span className="text-xs text-uam-muted">
                            {formatCompanyDateTime(item.createdAt)}
                          </span>
                        )}
                      </div>
                      <p
                        className={
                          item.isRead
                            ? "text-sm text-uam-muted"
                            : "text-sm font-medium text-[#142E38]"
                        }
                      >
                        {item.message}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/company-notifications/${encodeURIComponent(item.id)}`} aria-label={`Ver aviso: ${item.message}`}>Ver aviso</Link>
                      </Button>
                      {potentialHref && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          loading={busy}
                          disabled={Boolean(busyId)}
                          onClick={() => void handleOpenDestination(item)}
                        >
                          <ExternalLink className="size-3.5" aria-hidden="true" />
                          Abrir recurso
                        </Button>
                      )}
                      {!item.isRead && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          loading={busy}
                          disabled={Boolean(busyId) || notifications?.loading}
                          onClick={() => void handleMarkOne(item.id)}
                          aria-label={`Marcar como leída: ${item.message}`}
                        >
                          <Check className="size-3.5" aria-hidden="true" />
                          Marcar leída
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </CompanyLayout>
  );
}
