"use client";
import { useEffect, useRef, useState } from "react";
import {
  Sparkles,
  ScanSearch,
  MessageSquareText,
  GitCompareArrows,
  Loader2,
  ArrowDownToLine,
} from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  consultReviewAssistant,
  canConsultAssistant,
  type AssistantMode,
  type AssistantResult,
  type JobDetail,
} from "@/lib/adminManagement";
import { dateTime } from "@/lib/adminPresentation";
import type { ApiError } from "@/lib/apiClient";
import { errorMessage } from "./admin-ui";
const ERROR_TITLES: Record<string, string> = {
  AI_DISABLED: "La asistencia está desactivada",
  AI_KEY_REQUIRED: "Falta configurar Gemini",
  AI_KEY_INVALID: "Gemini rechazó la clave",
  AI_PERMISSION_DENIED: "Gemini no autorizó la consulta",
  AI_MODEL_UNAVAILABLE: "El modelo no está disponible",
  AI_QUOTA_EXCEEDED: "Se alcanzó la cuota de Gemini",
  AI_QUOTA_UNAVAILABLE: "El proyecto no tiene cuota disponible",
  AI_TIMEOUT: "La consulta tardó demasiado",
  AI_RESPONSE_TRUNCATED: "La respuesta quedó incompleta",
  AI_EVIDENCE_INVALID: "No pudimos verificar las referencias",
  AI_RESPONSE_INVALID: "La respuesta no pudo interpretarse",
  AI_PROVIDER_BUSY: "El proveedor está temporalmente ocupado",
};
const TOOLS = [
  { mode: "analyze" as const, title: "Analizar oferta", icon: ScanSearch },
  {
    mode: "observations" as const,
    title: "Sugerir observaciones",
    icon: MessageSquareText,
  },
  {
    mode: "compare" as const,
    title: "Comparar cambios",
    icon: GitCompareArrows,
  },
];
export function ReviewAssistant({
  job,
  onUseDraft,
}: {
  job: JobDetail;
  onUseDraft: (draft: string) => void;
}) {
  const [busy, setBusy] = useState<AssistantMode | null>(null),
    [result, setResult] = useState<AssistantResult | null>(null),
    [error, setError] = useState(""),
    [errorCode, setErrorCode] = useState("");
  const inFlight = useRef(false),
    version = useRef(0);
  useEffect(() => {
    const tracker = version;
    return () => {
      tracker.current++;
    };
  }, []);
  async function consult(mode: AssistantMode) {
    if (inFlight.current || !canConsultAssistant(job)) return;
    inFlight.current = true;
    const current = version.current;
    setBusy(mode);
    setError("");
    setErrorCode("");
    setResult(null);
    try {
      const data = await consultReviewAssistant(
        job.id,
        mode,
        job.reviewRequestEventId,
      );
      if (current === version.current) setResult(data);
    } catch (e) {
      if (current === version.current) {
        setErrorCode((e as ApiError)?.code || "");
        setError(
          errorMessage(
            e,
            "No pudimos consultar la IA. Reintenta o continúa manualmente.",
          ),
        );
      }
    } finally {
      inFlight.current = false;
      if (current === version.current) setBusy(null);
    }
  }
  return (
    <Card className="admin-ai-card">
      <CardHeader>
        <div className="flex items-center gap-2">
          <Sparkles className="size-5 text-primary" />
          <Badge variant="secondary">Asistencia de IA</Badge>
        </div>
        <CardTitle>Una segunda lectura para tu revisión</CardTitle>
        <CardDescription>
          Consulta el contenido de esta oferta. Tú decides qué observaciones
          utilizar y qué resolución aplicar.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        {!canConsultAssistant(job) && <Alert><AlertTitle>Revisión manual disponible</AlertTitle><AlertDescription>{job.assistantAvailability?.message || 'La asistencia externa no está disponible en este entorno. Puedes revisar la oferta y resolverla manualmente.'}</AlertDescription></Alert>}
        {canConsultAssistant(job) && <>
        <div className="flex flex-wrap gap-2">
          {TOOLS.map(({ mode, title, icon: Icon }) => (
            <Button
              key={mode}
              variant="outline"
              disabled={!!busy || (mode === "compare" && !job.hasPrevious)}
              onClick={() => void consult(mode)}
            >
              {busy === mode ? (
                <Loader2 className="animate-spin" data-icon="inline-start" />
              ) : (
                <Icon data-icon="inline-start" />
              )}
              {busy === mode ? "Consultando…" : title}
            </Button>
          ))}
        </div>
        {!job.hasPrevious && (
          <p className="text-xs text-muted-foreground">
            La comparación estará disponible cuando exista una copia anterior.
          </p>
        )}
        </>}
        {busy && (
          <p role="status" className="text-sm text-muted-foreground">
            Leyendo la oferta y comprobando sus referencias. La consulta puede
            tardar alrededor de un minuto.
          </p>
        )}
        {error && (
          <Alert variant="destructive">
            <AlertTitle>
              {ERROR_TITLES[errorCode] || "No se pudo completar la consulta"}
            </AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {result && (
          <section
            className="grid gap-4"
            aria-label="Resultado de la asistencia"
            aria-live="polite"
          >
            <p className="whitespace-pre-wrap text-sm leading-relaxed">
              {result.summary}
            </p>
            {result.findings.map((f, i) => (
              <div key={i} className="admin-ai-finding">
                <h3 className="text-sm font-semibold">{f.label}</h3>
                <blockquote className="my-2 border-l-2 border-primary pl-3 text-sm text-muted-foreground whitespace-pre-wrap">
                  {f.quote}
                </blockquote>
                <p className="text-sm leading-relaxed">{f.observation}</p>
              </div>
            ))}
            {!!result.changes.length && (
              <div className="grid gap-3">
                <h3 className="font-semibold">
                  Cambios comprobados entre las copias
                </h3>
                {result.changes.map((c) => (
                  <div key={c.field} className="admin-change">
                    <strong>{c.label}</strong>
                    <p>
                      <span>Antes</span>
                      {c.before}
                    </p>
                    <p>
                      <span>Ahora</span>
                      {c.after}
                    </p>
                  </div>
                ))}
              </div>
            )}
            {result.draft && (
              <div className="grid gap-3">
                <h3 className="font-semibold">Borrador para tu revisión</h3>
                <p className="whitespace-pre-wrap rounded-xl bg-muted p-4 text-sm leading-relaxed">
                  {result.draft}
                </p>
                {job.status === "PENDING_APPROVAL" && (
                  <Button
                    variant="outline"
                    onClick={() => onUseDraft(result.draft)}
                  >
                    <ArrowDownToLine data-icon="inline-start" />
                    Revisar y editar observaciones
                  </Button>
                )}
              </div>
            )}
            <p className="text-xs leading-relaxed text-muted-foreground">
              {result.notice} · {dateTime(result.generatedAt)}
            </p>
          </section>
        )}
      </CardContent>
      <CardFooter>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Se consulta únicamente el contenido de la oferta, sus copias y las
          observaciones anteriores. No se incluyen CV ni expedientes de
          candidatos.
        </p>
      </CardFooter>
    </Card>
  );
}
