"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { MailWarning } from "lucide-react";

import { AuthSplitShell } from "@/features/auth/components/auth-split-shell";
import { ParticipantOtpStep } from "@/features/auth/components/participant-otp-step";
import { ParticipantReviewStep } from "@/features/auth/components/participant-review-step";
import type { CompleteRegistrationReviewResult } from "@/features/auth/api/registration-api";

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const initialRequestId = searchParams.get("requestId")?.trim() ?? "";

  const [requestId, setRequestId] = useState(initialRequestId);
  const [reviewToken, setReviewToken] = useState<string | null>(null);
  const [directOutcome, setDirectOutcome] =
    useState<CompleteRegistrationReviewResult | null>(null);
  const [verified, setVerified] = useState(false);

  return (
    <AuthSplitShell
      activeTrack="participant"
      badgeLabel="Verificación OTP"
      panelTitle="Confirma tu correo institucional"
      panelDescription="Verifica tu dirección electrónica para habilitar tu cuenta en UAM Connect y continuar con la revisión de datos."
      backHref="/login"
      backLabel="Volver al inicio de sesión"
      formTitle={
        verified ? "Revisión de registro y estado" : "Verificación de correo"
      }
      formDescription={
        verified
          ? "Confirma tus datos académicos para activar el acceso."
          : "Ingresa el código de 6 dígitos enviado a tu correo."
      }
    >
      {verified ? (
        <ParticipantReviewStep
          reviewToken={reviewToken}
          directOutcome={directOutcome}
          onRestartRegistration={() => {
            setVerified(false);
            setReviewToken(null);
            setDirectOutcome(null);
          }}
        />
      ) : requestId ? (
        <ParticipantOtpStep
          requestId={requestId}
          reviewRegistration
          onRequestIdUpdated={setRequestId}
          onVerified={(result) => {
            if (result.reviewToken) {
              setReviewToken(result.reviewToken);
              setDirectOutcome(null);
            } else {
              setReviewToken(null);
              setDirectOutcome({
                completed: true,
                approvalStatus: result.approvalStatus,
                canApply: result.canApply,
              });
            }
            setVerified(true);
          }}
        />
      ) : (
        <div className="space-y-4 rounded-2xl border border-[#D9822B]/35 bg-[#FFF4D9] p-5 text-sm text-[#825500]">
          <div className="flex items-start gap-3">
            <MailWarning className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1 space-y-1 wrap-break-word">
              <h2 className="font-bold">
                Sesión de verificación no encontrada
              </h2>
              <p className="text-xs leading-relaxed">
                Para verificar tu correo de forma segura, inicia sesión con tu
                cuenta pendiente o comienza un registro nuevo desde el paso de
                identificación CIF.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/login"
              className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[#007985] px-4 text-xs font-semibold text-white hover:bg-[#073F4B]"
            >
              Ir a iniciar sesión
            </Link>
            <Link
              href="/register"
              className="inline-flex min-h-10 items-center justify-center rounded-xl border border-[#D8E3E6] bg-white px-4 text-xs font-semibold text-[#073F4B] hover:bg-[#F4F7F8]"
            >
              Ir al registro
            </Link>
          </div>
        </div>
      )}
    </AuthSplitShell>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-[#F4F7F8] text-sm text-[#566D77]">
          Cargando verificación de correo...
        </div>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}
