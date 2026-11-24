"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AlertCircle, CheckCircle2, MailCheck, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  confirmEmailVerification,
  resendEmailVerification,
  type EmailVerificationConfirmResult,
} from "@/features/auth/api/registration-api";
import {
  OTP_CODE_REGEX,
  mapRegistrationApiErrorMessage,
  normalizeOtpInput,
} from "@/features/auth/utils/validation";

const RESEND_COOLDOWN_SECONDS = 60;

interface ParticipantOtpStepProps {
  requestId: string;
  emailHint?: string | null;
  reviewRegistration?: boolean;
  onRequestIdUpdated?: (nextRequestId: string) => void;
  onVerified: (result: EmailVerificationConfirmResult) => void;
  onBackToCredentials?: () => void;
  backLabel?: string;
}

export function ParticipantOtpStep({
  requestId,
  emailHint,
  reviewRegistration = true,
  onRequestIdUpdated,
  onVerified,
  onBackToCredentials,
  backLabel = "Corregir mi correo",
}: ParticipantOtpStepProps) {
  const [overrideRequestId, setOverrideRequestId] = useState<string | null>(null);
  const activeRequestId = overrideRequestId ?? requestId;
  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    const normalizedCode = normalizeOtpInput(code);
    if (!OTP_CODE_REGEX.test(normalizedCode)) {
      setErrorMessage("Ingresa el código de verificación de 6 dígitos.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await confirmEmailVerification({
        requestId: activeRequestId,
        code: normalizedCode,
        reviewRegistration,
      });
      onVerified(result);
    } catch (error) {
      setErrorMessage(
        mapRegistrationApiErrorMessage(
          error,
          "El código ingresado es incorrecto o ya expiró. Verifica e intenta de nuevo.",
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (cooldownSeconds > 0 || resending) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setResending(true);

    try {
      const response = await resendEmailVerification(activeRequestId);
      if (response.requestId && response.requestId !== activeRequestId) {
        setOverrideRequestId(response.requestId);
        onRequestIdUpdated?.(response.requestId);
      }
      setCooldownSeconds(RESEND_COOLDOWN_SECONDS);
      setStatusMessage(
        "Enviamos un nuevo código de 6 dígitos a tu correo registrado.",
      );
    } catch (error) {
      setErrorMessage(
        mapRegistrationApiErrorMessage(
          error,
          "No fue posible reenviar el código en este momento.",
        ),
      );
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3 rounded-2xl border border-[#BCE3E8] bg-[#E7F6F6] p-4 text-sm text-[#073F4B]">
        <MailCheck
          className="mt-0.5 h-5 w-5 shrink-0 text-[#007A87]"
          aria-hidden="true"
        />
        <div className="space-y-1">
          <p className="font-semibold">
            Código de verificación enviado
            {emailHint ? ` a ${emailHint}` : ""}
          </p>
          <p className="text-xs leading-relaxed text-[#142E38]">
            Revisa tu bandeja de entrada o carpeta de correo no deseado e ingresa
            los 6 dígitos para confirmar tu titularidad institucional.
          </p>
        </div>
      </div>

      {statusMessage ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-2xl border border-[#17694A]/25 bg-[#E9F5EE] p-3.5 text-sm text-[#17694A]"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
      ) : null}

      {errorMessage ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-[#B33232]/25 bg-[#FDEEEE] p-3.5 text-sm text-[#B33232]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="space-y-2">
          <label
            htmlFor="participant-otp-input"
            className="block text-sm font-semibold text-[#142E38]"
          >
            Código de verificación (6 dígitos)
          </label>
          <Input
            id="participant-otp-input"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="000000"
            maxLength={6}
            value={code}
            onChange={(event) => setCode(normalizeOtpInput(event.target.value))}
            disabled={submitting}
            className="min-h-12 text-center text-lg font-bold tracking-[0.4em]"
          />
          <p className="text-xs text-[#566D77]">
            Por seguridad, el código vence en pocos minutos y admite un número
            limitado de intentos.
          </p>
        </div>

        <Button
          type="submit"
          size="lg"
          disabled={submitting}
          className="w-full"
        >
          {submitting ? "Verificando código..." : "Confirmar correo y continuar"}
        </Button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <Button
          type="button"
          variant="outline"
          disabled={resending || cooldownSeconds > 0}
          onClick={() => void handleResend()}
        >
          <RefreshCw
            className={`h-4 w-4 ${resending ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          {resending
            ? "Reenviando..."
            : cooldownSeconds > 0
              ? `Reenviar en ${cooldownSeconds} s`
              : "Reenviar código"}
        </Button>

        {onBackToCredentials ? (
          <button
            type="button"
            onClick={onBackToCredentials}
            className="inline-flex min-h-10 items-center text-xs font-semibold text-[#007A87] underline underline-offset-4 hover:text-[#073F4B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0099A8]"
          >
            {backLabel}
          </button>
        ) : null}
      </div>
    </div>
  );
}
