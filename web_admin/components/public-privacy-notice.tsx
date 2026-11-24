"use client";

import { useEffect, useState } from "react";
import { getPublicPrivacyPolicy, type PublicPrivacyPolicy } from "@/lib/apiClient";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export function PublicPrivacyNotice() {
  const [policy, setPolicy] = useState<PublicPrivacyPolicy | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    getPublicPrivacyPolicy(controller.signal).then(value => {
      if (!controller.signal.aborted) setPolicy(value);
    }).catch(() => {
      if (!controller.signal.aborted) setError(true);
    });
    return () => controller.abort();
  }, [retry]);
  if (error) return <Alert variant="destructive"><AlertTitle>No pudimos consultar el aviso</AlertTitle><AlertDescription>El registro requiere consultar y aceptar el aviso vigente.<Button variant="outline" onClick={() => { setError(false); setPolicy(null); setRetry(value => value + 1); }}>Reintentar</Button></AlertDescription></Alert>;
  if (!policy) return <div role="status" aria-label="Consultando aviso" className="flex flex-col gap-3"><Skeleton className="h-6 w-48" /><Skeleton className="h-40 w-full" /></div>;
  return <div className="flex flex-col gap-6">
    {!policy.registrationAvailable && <Alert><AlertTitle>Configuración institucional pendiente</AlertTitle><AlertDescription>El registro permanece cerrado mientras se configura y aprueba el aviso para datos reales.</AlertDescription></Alert>}
    {policy.version && <p className="text-sm text-muted-foreground">Versión vigente: {policy.version}</p>}
    {policy.responsible && <section><h2 className="font-semibold">Responsable y contacto</h2><p>{policy.responsible}</p><p>{policy.contact}</p></section>}
    <section><h2 className="font-semibold">Finalidad</h2><p>{policy.purpose}</p></section>
    <section><h2 className="font-semibold">Conservación</h2><p>{policy.retention}</p></section>
    <section><h2 className="font-semibold">Aviso completo</h2><p className="whitespace-pre-wrap break-words leading-relaxed">{policy.content}</p></section>
  </div>;
}
