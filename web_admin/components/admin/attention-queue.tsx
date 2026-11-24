"use client";
import Link from "next/link";
import { useEffect } from "react";
import { Clock3, ArrowUpRight } from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  AdminError,
  AdminEmpty,
  AdminLoading,
  useAdminQuery,
} from "./admin-ui";
import { getAttentionQueue, waitingLabel } from "@/lib/adminManagement";
export function AttentionQueue() {
  const { data, error, loading, refresh } = useAdminQuery(getAttentionQueue);
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 60000);
    return () => clearInterval(timer);
  }, [refresh]);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Clock3 className="size-5" />
          Prioriza tu próxima revisión
        </CardTitle>
        <CardDescription>
          Solicitudes pendientes, empezando por las más antiguas. Resaltamos las
          que llevan al menos tres días en espera.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {error ? (
          <AdminError message={error} onRetry={() => void refresh()} />
        ) : loading && !data ? (
          <AdminLoading />
        ) : data?.length ? (
          <ul className="grid gap-2">
            {data.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="admin-attention-row">
                  <div className="grid min-w-0 gap-1">
                    <span className="break-words font-semibold">
                      {item.title}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {item.kind}
                    </span>
                  </div>
                  <span className="flex shrink-0 items-center gap-2">
                    <Badge
                      variant={
                        item.waitingHours >= 72 ? "default" : "secondary"
                      }
                    >
                      {waitingLabel(item.waitingHours)}
                    </Badge>
                    <ArrowUpRight className="size-4" aria-hidden="true" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <AdminEmpty
            title="No hay solicitudes pendientes"
            description="Las nuevas solicitudes aparecerán aquí para que puedas revisarlas."
          />
        )}
      </CardContent>
    </Card>
  );
}
