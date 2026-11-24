import Link from "next/link";
import { RotateCcw, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { AuthSplitShell } from "@/features/auth/components/auth-split-shell";

interface StepRecoveryCopy {
  track: "participant" | "company" | "neutral";
  title: string;
  description: string;
  primaryHref: string;
  primaryLabel: string;
  secondaryHref: string;
  secondaryLabel: string;
}

function getRecoveryCopy(step: string): StepRecoveryCopy {
  switch (step) {
    case "verification":
      return {
        track: "participant",
        title: "Retoma la verificación de tu correo",
        description:
          "Por seguridad, limpiamos los datos temporales de verificación tras la interrupción. Inicia sesión con tu cuenta registrada para recibir o confirmar tu código OTP.",
        primaryHref: "/login",
        primaryLabel: "Ir al acceso participante",
        secondaryHref: "/register",
        secondaryLabel: "Comenzar nuevo registro",
      };
    case "review":
      return {
        track: "participant",
        title: "Retoma la revisión de tu registro",
        description:
          "El enlace temporal de revisión no persiste entre recargas por protección de datos personales. Inicia sesión para generar uno nuevo o reinicia tu registro.",
        primaryHref: "/login",
        primaryLabel: "Iniciar sesión y reanudar",
        secondaryHref: "/register",
        secondaryLabel: "Reiniciar registro CIF",
      };
    case "password-change":
      return {
        track: "company",
        title: "Retoma el cambio de contraseña temporal",
        description:
          "La autorización transitoria para cambio obligatorio solo permanece en memoria activa. Inicia sesión nuevamente con tu contraseña temporal para definir tu clave definitiva.",
        primaryHref: "/company-login",
        primaryLabel: "Acceso para empresas",
        secondaryHref: "/login",
        secondaryLabel: "Acceso participante",
      };
    case "company":
      return {
        track: "company",
        title: "Reinicia el registro empresarial de forma segura",
        description:
          "Ningún dato parcial de empresa se conserva en este navegador si el proceso se interrumpe. Revisa los términos institucionales e ingresa nuevamente los datos fiscales.",
        primaryHref: "/company-terms",
        primaryLabel: "Revisar términos y comenzar",
        secondaryHref: "/company-login",
        secondaryLabel: "Ya tenemos cuenta",
      };
    default:
      return {
        track: "neutral",
        title: "Reinicia tu recorrido de forma segura",
        description:
          "Esta pestaña no conserva credenciales ni formularios incompletos previos. Elige cómo deseas continuar hacia UAM Connect.",
        primaryHref: "/role-selection",
        primaryLabel: "Elegir tipo de cuenta",
        secondaryHref: "/welcome",
        secondaryLabel: "Conocer UAM Connect",
      };
  }
}

interface AuthRestartViewProps {
  step: string;
}

export function AuthRestartView({ step }: AuthRestartViewProps) {
  const copy = getRecoveryCopy(step);

  return (
    <AuthSplitShell
      activeTrack={copy.track}
      badgeLabel="Recuperación segura AUTH-06"
      panelTitle="Continuidad segura sin exponer datos previos"
      panelDescription="Cada pestaña de UAM Connect protege tu información privada limpiando automáticamente borradores o tokens temporales al recargar o interrumpir un flujo."
      backHref="/role-selection"
      backLabel="Cambiar tipo de cuenta"
      formTitle={copy.title}
      formDescription={copy.description}
    >
      <div className="space-y-5">
        <div className="flex items-start gap-3 rounded-2xl border border-[#BCE3E8] bg-[#E7F6F6] p-4 text-sm text-[#073F4B]">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#007A87]" aria-hidden="true" />
          <div className="min-w-0 flex-1 space-y-1 wrap-break-word">
            <p className="font-semibold">Aislamiento activo de sesión</p>
            <p className="text-xs leading-relaxed text-[#142E38]">
              No reutilizamos sesiones de otras pestañas ni exponemos datos de
              cuentas anteriores tras una interrupción.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <Button asChild size="lg">
            <Link href={copy.primaryHref}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              {copy.primaryLabel}
            </Link>
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link href={copy.secondaryHref}>{copy.secondaryLabel}</Link>
          </Button>
        </div>
      </div>
    </AuthSplitShell>
  );
}
