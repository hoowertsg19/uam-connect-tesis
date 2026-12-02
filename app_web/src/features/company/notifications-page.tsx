"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, Check, CheckCheck, ExternalLink, RefreshCw } from "lucide-react";

import { CompanyContentLoading, CompanyPageHeader } from "@/components/layout/company-workspace";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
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
      <div className="company-workspace">
        <CompanyPageHeader section="notifications" title="Buzón de notificaciones"
          description="Consulta los avisos de tus vacantes y postulaciones."
          actions={<>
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
            <Button asChild variant="outline" size="sm">
              <Link href="/company-settings">Preferencias</Link>
            </Button>
          </>}
        />

        <section className="company-panel company-list-panel" aria-label="Listado de notificaciones">
          <div className="company-list-tools">
            <div>
              <h2 className="company-section-title">Avisos de tu empresa</h2>
              {inbox && <p className="company-list-summary">
                <strong>{inbox.unreadCount} sin leer</strong> · {allItems.length} {allItems.length === 1 ? "aviso" : "avisos"}
              </p>}
            </div>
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
          </div>
          <div className="company-list-toolbar">
          <div className="company-filters" role="group" aria-label="Filtrar notificaciones">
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
                variant="ghost"
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
              >
                {label}
              </Button>
            ))}
          </div>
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
            <CompanyContentLoading title="Cargando avisos empresariales…" />
          ) : notifications?.error && !inbox ? (
            <ErrorState
              title="No pudimos cargar tus notificaciones"
              description={notifications.error.message}
              onRetry={() => void notifications.refresh()}
            />
          ) : filteredItems.length === 0 ? (
            <EmptyState
              className="company-empty"
              icon={<Bell size={22} aria-hidden="true" />}
              title={filter === "read" ? "No hay avisos leídos" : "Tu buzón está al día"}
              description={filter === "read"
                ? "Los avisos que marques como leídos aparecerán aquí."
                : "Aquí verás novedades sobre tus vacantes y postulaciones."}
            />
          ) : (
            <ul className="company-list">
              {filteredItems.map((item) => {
                const potentialHref = resolveCompanyNotificationHref(item);
                const busy = busyId === item.id;
                return (
                  <li
                    key={item.id}
                    id={`company-notification-${item.id}`}
                    className="company-record company-record--row company-notice"
                    data-unread={!item.isRead || undefined}
                  >
                    <div className="company-record-identity">
                      <span className="company-record-icon" aria-hidden="true"><Bell /></span>
                      <div className="grid min-w-0 gap-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={item.isRead ? "neutral" : "brand"}>
                          {item.isRead ? "Leída" : "Nueva"}
                        </Badge>
                        {item.createdAt && (
                          <time dateTime={item.createdAt} className="text-xs text-uam-muted">
                            {formatCompanyDateTime(item.createdAt)}
                          </time>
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
  );
}
