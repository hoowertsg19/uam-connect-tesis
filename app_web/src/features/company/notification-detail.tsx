"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CompanyLayout } from "@/components/layout/company-layout";
import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useApiRequest } from "@/hooks/use-api-request";
import { ApiError } from "@/lib/api";
import { isResourceId } from "@/lib/legacy-navigation";
import { COMPANY_NOTIFICATIONS_PATH, getCompanyNotification, resolveCompanyNotificationHref, type CompanyNotification } from "./notifications-api";
import { useCompanyNotifications } from "./notifications-provider";
import { formatCompanyDateTime } from "./status-labels";

export function CompanyNotificationDetail({ id }: { id: string }) {
  const { data, loading, error, execute } = useApiRequest<CompanyNotification>();
  const notifications = useCompanyNotifications();
  const [busy, setBusy] = useState(false);
  const [markError, setMarkError] = useState(false);
  const reload = useCallback(() => execute((signal) => {
    if (!isResourceId(id)) throw new ApiError({ kind: "http", status: 404, message: "Aviso no disponible." });
    return getCompanyNotification(id, signal);
  }), [execute, id]);
  useEffect(() => { void reload(); }, [reload]);

  const isRead = data?.isRead || notifications?.inbox?.notifications.some((item) => item.id === id && item.isRead);
  const href = data && resolveCompanyNotificationHref(data);
  const markRead = async () => {
    if (!notifications || busy) return;
    setBusy(true);
    setMarkError(false);
    try {
      setMarkError(!await notifications.markRead(id));
    } finally {
      setBusy(false);
    }
  };

  return (
    <CompanyLayout activeItem="notifications" section="Detalle de notificación">
      <div className="company-workspace">
        <Button asChild variant="outline" size="sm" className="justify-self-start">
          <Link href={COMPANY_NOTIFICATIONS_PATH}>Volver a notificaciones</Link>
        </Button>
        <h1 className="text-2xl font-bold">Detalle de notificación</h1>
        {loading || (!data && !error) ? <LoadingState title="Cargando aviso..." /> : error ? (
          <ErrorState title={error.status === 403 || error.status === 404 ? "Aviso no disponible" : "No pudimos cargar el aviso"}
            description={error.status === 403 || error.status === 404 ? "Comprueba el enlace o vuelve al buzón de tu cuenta." : error.message}
            onRetry={() => void reload()} />
        ) : data && (
          <article className="company-panel grid min-w-0 gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={isRead ? "neutral" : "brand"}>{isRead ? "Leída" : "Nueva"}</Badge>
              {data.createdAt && <time dateTime={data.createdAt} className="text-sm text-uam-muted">{formatCompanyDateTime(data.createdAt)}</time>}
            </div>
            <p className="whitespace-pre-line [overflow-wrap:anywhere]">{data.message}</p>
            {markError && <p role="alert">No pudimos confirmar la lectura del aviso. Intenta nuevamente.</p>}
            <div className="flex flex-wrap gap-2">
              {href && <Button asChild size="sm"><Link href={href}>Abrir recurso</Link></Button>}
              {!isRead && <Button type="button" size="sm" variant="outline" loading={busy} disabled={!notifications || busy}
                onClick={() => void markRead()}>Marcar leída</Button>}
            </div>
          </article>
        )}
      </div>
    </CompanyLayout>
  );
}
