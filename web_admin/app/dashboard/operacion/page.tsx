"use client";
import { useEffect } from "react";
import { Activity, Mail, RefreshCw, Bot, Clock3 } from "lucide-react";
import AnimatedContent from "@/components/AnimatedContent";
import {
  AdminPageHeader,
  AdminError,
  AdminLoading,
  useAdminQuery,
} from "@/components/admin/admin-ui";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { getOperations } from "@/lib/adminManagement";
import { dateTime, number } from "@/lib/adminPresentation";
const STATE: Record<string, string> = {
  healthy: "Funcionando",
  failed: "Requiere atención",
  stale: "Sin señal reciente",
  unknown: "Sin señal disponible",
};
const MAIL: Record<string, string> = {
  SENT: "Enviados",
  PENDING: "En cola",
  PROCESSING: "En proceso",
  BLOCKED: "Bloqueados",
  FAILED: "Con fallo",
};
export default function OperationsPage() {
  const { data, error, loading, refresh } = useAdminQuery(getOperations);
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 30000);
    return () => clearInterval(timer);
  }, [refresh]);
  return (
    <div className="grid gap-6">
      <AnimatedContent trigger="mount" distance={16} duration={0.4}>
        <AdminPageHeader
          title="Estado del servicio"
          description="Comprueba el estado del correo, los avisos periódicos y la disponibilidad configurada de la asistencia de IA."
          eyebrow="Seguimiento operativo"
          icon={Activity}
          actions={
            <Button
              variant="outline"
              disabled={loading}
              onClick={() => void refresh()}
            >
              <RefreshCw data-icon="inline-start" />
              Actualizar
            </Button>
          }
        />
      </AnimatedContent>
      {error ? (
        <AdminError message={error} onRetry={() => void refresh()} />
      ) : loading && !data ? (
        <AdminLoading />
      ) : (
        data && (
          <>
            <p className="text-xs text-muted-foreground">
              Última consulta: {dateTime(data.checkedAt)} · Se actualiza cada 30
              segundos mientras esta pestaña está visible.
            </p>
            <div className="grid gap-6 xl:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Mail className="size-5" />
                    Correo del programa
                  </CardTitle>
                  <CardDescription>
                    La configuración disponible no garantiza la entrega al buzón
                    del destinatario.
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-5">
                  <Badge
                    variant={data.mail.configured ? "secondary" : "destructive"}
                    className="justify-self-start"
                  >
                    {data.mail.configured
                      ? "Preparado para enviar"
                      : "Envío no disponible"}
                  </Badge>
                  <div className="grid grid-cols-2 gap-4">
                    {Object.entries(MAIL).map(([key, label]) => (
                      <div className="admin-operation-count" key={key}>
                        <strong>{number(data.mail.counts[key] ?? 0)}</strong>
                        <span>{label}</span>
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Último envío registrado:{" "}
                    {data.mail.lastSentAt
                      ? dateTime(data.mail.lastSentAt)
                      : "Todavía no hay envíos confirmados"}
                  </p>
                  {(data.mail.counts.FAILED || 0) +
                    (data.mail.counts.BLOCKED || 0) >
                    0 && (
                    <Alert>
                      <AlertTitle>
                        Hay correos que requieren atención
                      </AlertTitle>
                      <AlertDescription>
                        Los bloqueados esperan una configuración de correo
                        disponible. Los fallos definitivos deben revisarse con
                        quien administra el servicio.
                      </AlertDescription>
                    </Alert>
                  )}
                </CardContent>
              </Card>
              <div className="grid content-start gap-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Clock3 className="size-5" />
                      Avisos periódicos
                    </CardTitle>
                    <CardDescription>
                      Señal del proceso que entrega correos y prepara
                      recordatorios.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="grid gap-4">
                    <Badge
                      variant={
                        data.worker.state === "healthy"
                          ? "secondary"
                          : "outline"
                      }
                      className="justify-self-start"
                    >
                      {STATE[data.worker.state] || STATE.unknown}
                    </Badge>
                    <p className="text-xs text-muted-foreground">
                      {data.worker.checkedAt
                        ? "Última señal: " + dateTime(data.worker.checkedAt)
                        : "No se recibió una señal verificable del proceso."}
                    </p>
                    {data.worker.components &&
                      Object.entries({
                        outbox: "Entrega de correo",
                        alerts: "Recordatorios",
                        cleanup: "Limpieza de archivos temporales",
                      }).map(([key, label]) => (
                        <div
                          className="flex flex-wrap justify-between gap-2 text-sm"
                          key={key}
                        >
                          <span>{label}</span>
                          <span>
                            {data.worker.state === "stale"
                              ? "Señal vencida"
                              : STATE[
                                  data.worker.components?.[key] || "unknown"
                                ]}
                          </span>
                        </div>
                      ))}
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Bot className="size-5" />
                      Asistencia de IA
                    </CardTitle>
                    <CardDescription>
                      Las herramientas están dentro de cada expediente de
                      vacante.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="grid gap-3">
                    <Badge variant="secondary" className="justify-self-start">
                      {data.ai.enabled
                        ? "Habilitada en la configuración"
                        : "Sin habilitar"}
                    </Badge>
                    <p className="text-sm text-muted-foreground">
                      {data.ai.enabled
                        ? "La conexión con el proveedor se comprueba al realizar una consulta."
                        : "La revisión manual sigue disponible. La asistencia requiere que se habilite el proveedor en el servicio."}
                    </p>
                  </CardContent>
                </Card>
              </div>
            </div>
          </>
        )
      )}
    </div>
  );
}
