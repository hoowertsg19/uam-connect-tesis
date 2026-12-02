"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, KeyRound, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  requestPasswordRecovery,
  resetPasswordWithOtp,
  verifyRecoveryOtp,
} from "@/features/auth/api/registration-api";
import {
  AuthSplitShell,
  type AuthSplitStepItem,
} from "@/features/auth/components/auth-split-shell";
import { PasswordStrengthField } from "@/features/auth/components/password-strength-field";
import { SharedReviewNotice, useAcademicPilotNotice } from "@/features/auth/components/shared-review-notice";
import { useOptionalSession } from "@/features/auth/context/session-provider";
import {
  INVALID_EMAIL_MESSAGE,
  OTP_CODE_REGEX,
  PASSWORD_POLICY_REGEX,
  isValidGeneralEmail,
  mapRegistrationApiErrorMessage,
  normalizeEmailInput,
  normalizeOtpInput,
} from "@/features/auth/utils/validation";

type RecoveryStep = 1 | 2 | 3 | 4;

const RECOVERY_STEPS: readonly AuthSplitStepItem[] = [
  {
    label: "Correo asociado",
    description: "Indica el correo vinculado a tu cuenta UAM Connect.",
  },
  {
    label: "Verificación OTP",
    description: "Ingresa el código temporal de 6 dígitos enviado a tu buzón.",
  },
  {
    label: "Nueva contraseña",
    description: "Establece una clave segura que cumpla la política UAM.",
  },
  {
    label: "Confirmación",
    description: "Sesiones anteriores revocadas; listo para ingresar.",
  },
];

interface ForgotPasswordViewProps {
  track?: "participant" | "company";
}

export function ForgotPasswordView({
  track = "participant",
}: ForgotPasswordViewProps) {
  const isCompany = track === "company";
  const loginHref = isCompany ? "/company-login" : "/login";
  const session = useOptionalSession();
  const sharedSession = Boolean(session?.user?.sharedReviewAccount);
  const academicPilot = useAcademicPilotNotice(sharedSession);

  const [step, setStep] = useState<RecoveryStep>(1);
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [busy, setBusy] = useState(false);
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

  const handleRequestSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    const normalizedEmail = normalizeEmailInput(email);
    if (!isValidGeneralEmail(normalizedEmail)) {
      setErrorMessage(INVALID_EMAIL_MESSAGE);
      return;
    }

    setBusy(true);
    try {
      await requestPasswordRecovery(normalizedEmail);
      setOtp("");
      setCooldownSeconds(60);
      setStatusMessage(
        "Si el correo corresponde a una cuenta activa con buzón habilitado, recibirás un código OTP de 6 dígitos en los próximos instantes.",
      );
      setStep(2);
    } catch (error) {
      setErrorMessage(
        mapRegistrationApiErrorMessage(
          error,
          "No pudimos procesar la solicitud de recuperación. Intenta nuevamente.",
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  const handleResendOtp = async () => {
    if (cooldownSeconds > 0 || resending) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setResending(true);

    try {
      await requestPasswordRecovery(normalizeEmailInput(email));
      setCooldownSeconds(60);
      setStatusMessage(
        "Si el correo corresponde a una cuenta activa con buzón habilitado, recibirás un nuevo código de recuperación.",
      );
    } catch (error) {
      setErrorMessage(
        mapRegistrationApiErrorMessage(
          error,
          "No fue posible reenviar el código de recuperación.",
        ),
      );
    } finally {
      setResending(false);
    }
  };

  const handleVerifyOtp = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    const cleanOtp = normalizeOtpInput(otp);
    setOtp(cleanOtp);
    if (!OTP_CODE_REGEX.test(cleanOtp)) {
      setErrorMessage("Ingresa el código OTP de 6 dígitos.");
      return;
    }

    setBusy(true);
    try {
      const response = await verifyRecoveryOtp(
        normalizeEmailInput(email),
        cleanOtp,
      );
      if (!response.valid) {
        setErrorMessage(
          "El código ingresado no es válido o ya expiró. Solicita otro código.",
        );
        return;
      }
      setNewPassword("");
      setConfirmPassword("");
      setStep(3);
    } catch (error) {
      setErrorMessage(
        mapRegistrationApiErrorMessage(
          error,
          "El código ingresado es incorrecto o ya expiró.",
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  const handleResetSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);

    if (!PASSWORD_POLICY_REGEX.test(newPassword)) {
      setErrorMessage(
        "La contraseña debe tener entre 8 y 128 caracteres, al menos 1 mayúscula, 1 número y 1 símbolo.",
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage("Las contraseñas no coinciden.");
      return;
    }

    setBusy(true);
    try {
      await resetPasswordWithOtp({
        email: normalizeEmailInput(email),
        otp: normalizeOtpInput(otp),
        newPassword,
      });
      setOtp("");
      setNewPassword("");
      setConfirmPassword("");
      setStep(4);
    } catch (error) {
      setErrorMessage(
        mapRegistrationApiErrorMessage(
          error,
          "No fue posible actualizar la contraseña. Verifica que el código siga vigente.",
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  const stepTitles: Record<RecoveryStep, { title: string; description: string }> =
    {
      1: {
        title: "¿Olvidaste tu contraseña?",
        description:
          "Ingresa el correo registrado en tu cuenta para enviarte un código de verificación temporal.",
      },
      2: {
        title: "Ingresa el código de seguridad",
        description:
          "Si recibiste un código temporal en tu buzón habilitado, escribe los 6 dígitos para autorizar el cambio de contraseña.",
      },
      3: {
        title: "Define tu nueva contraseña",
        description:
          "Elige una clave robusta. Por seguridad, todas tus sesiones activas previas quedarán cerradas.",
      },
      4: {
        title: "Contraseña restablecida",
        description:
          "Tu acceso fue actualizado correctamente y las sesiones previas fueron revocadas.",
      },
    };

  return (
    <AuthSplitShell
      activeTrack={isCompany ? "company" : "participant"}
      badgeLabel="Recuperación segura"
      panelTitle="Recupera tu acceso a UAM Connect sin riesgos"
      panelDescription="Protegemos tu identidad con códigos OTP de un solo uso y revocación inmediata de sesiones anteriores al actualizar tu contraseña."
      stepIndex={step}
      steps={RECOVERY_STEPS}
      backHref={loginHref}
      backLabel={isCompany ? "Volver a acceso empresa" : "Volver a acceso participante"}
      formTitle={stepTitles[step].title}
      formDescription={stepTitles[step].description}
    >
      <SharedReviewNotice
        visible={(sharedSession || academicPilot) && step !== 4}
        className="mb-1"
      />
      {statusMessage && step === 2 ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-2xl border border-[#BCE3E8] bg-[#E7F6F6] p-3.5 text-xs leading-relaxed text-[#073F4B]"
        >
          <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-[#007A87]" aria-hidden="true" />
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

      {step === 1 ? (
        <form onSubmit={handleRequestSubmit} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="recovery-email-input"
              className="block text-sm font-semibold text-[#142E38]"
            >
              Correo electrónico registrado
            </label>
            <Input
              id="recovery-email-input"
              type="email"
              autoComplete="email"
              placeholder="nombre@correo.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={busy}
              required
            />
          </div>

          <Button type="submit" size="lg" disabled={busy} className="w-full">
            {busy ? "Enviando solicitud..." : "Enviar código OTP"}
          </Button>
        </form>
      ) : null}

      {step === 2 ? (
        <form onSubmit={handleVerifyOtp} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="recovery-otp-input"
              className="block text-sm font-semibold text-[#142E38]"
            >
              Código OTP de 6 dígitos
            </label>
            <Input
              id="recovery-otp-input"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              value={otp}
              onChange={(event) => setOtp(normalizeOtpInput(event.target.value))}
              disabled={busy}
              className="min-h-12 text-center text-lg font-bold tracking-[0.4em]"
            />
          </div>

          <Button type="submit" size="lg" disabled={busy} className="w-full">
            {busy ? "Validando código..." : "Verificar código"}
          </Button>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <Button
              type="button"
              variant="outline"
              disabled={resending || cooldownSeconds > 0}
              onClick={() => void handleResendOtp()}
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

            <button
              type="button"
              onClick={() => {
                setErrorMessage(null);
                setStatusMessage(null);
                setStep(1);
              }}
              className="text-xs font-semibold text-[#007A87] underline underline-offset-4 hover:text-[#073F4B]"
            >
              Cambiar correo
            </button>
          </div>
        </form>
      ) : null}

      {step === 3 ? (
        <form onSubmit={handleResetSubmit} noValidate className="space-y-4">
          <PasswordStrengthField
            id="recovery-new-password"
            label="Nueva contraseña"
            value={newPassword}
            onChange={setNewPassword}
            showStrengthMeter
            disabled={busy}
          />

          <PasswordStrengthField
            id="recovery-confirm-password"
            label="Confirmar nueva contraseña"
            value={confirmPassword}
            onChange={setConfirmPassword}
            placeholder="Repite tu nueva contraseña"
            disabled={busy}
          />

          <div className="flex flex-wrap gap-3 pt-1">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => setStep(2)}
            >
              Atrás
            </Button>
            <Button type="submit" size="lg" disabled={busy} className="flex-1">
              {busy ? "Actualizando contraseña..." : "Guardar nueva contraseña"}
            </Button>
          </div>
        </form>
      ) : null}

      {step === 4 ? (
        <div className="space-y-5 rounded-2xl border border-[#17694A]/25 bg-[#E9F5EE] p-6">
          <div className="flex items-start gap-3 text-[#17694A]">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0" aria-hidden="true" />
            <div className="space-y-1.5">
              <h2 className="text-lg font-bold">
                Tu contraseña ha sido actualizada
              </h2>
              <p className="text-sm leading-relaxed text-[#142E38]">
                Ya puedes iniciar sesión con tu nueva contraseña. Cualquier sesión
                abierta anteriormente en otros dispositivos o pestañas quedó
                revocada por seguridad.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link href="/login">Ir a acceso participante</Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link href="/company-login">Ir a acceso empresa</Link>
            </Button>
          </div>
        </div>
      ) : null}
    </AuthSplitShell>
  );
}
