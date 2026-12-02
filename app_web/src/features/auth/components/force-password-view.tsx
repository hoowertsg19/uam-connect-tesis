"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, LockKeyhole, ShieldAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { changeInitialPassword } from "@/features/auth/api/registration-api";
import { AuthSplitShell } from "@/features/auth/components/auth-split-shell";
import { PasswordStrengthField } from "@/features/auth/components/password-strength-field";
import { SharedReviewNotice } from "@/features/auth/components/shared-review-notice";
import { useSession } from "@/features/auth/context/session-provider";
import {
  PASSWORD_POLICY_REGEX,
  mapRegistrationApiErrorMessage,
} from "@/features/auth/utils/validation";

export function ForcePasswordView() {
  const { pendingAuthChallenge, clearPendingAuthChallenge } = useSession();

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [completedTrack, setCompletedTrack] = useState<
    "company" | "participant" | null
  >(null);

  const activeChallenge =
    pendingAuthChallenge?.kind === "password_change_required"
      ? pendingAuthChallenge
      : null;

  const returnHref =
    completedTrack === "participant"
      ? "/login"
      : activeChallenge?.track === "participant"
        ? "/login"
        : "/company-login";

  const handleOpenConfirm = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);

    if (!PASSWORD_POLICY_REGEX.test(newPassword)) {
      setErrorMessage(
        "La contraseña definitiva debe tener entre 8 y 128 caracteres, al menos 1 mayúscula, 1 número y 1 símbolo.",
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage("Las contraseñas ingresadas no coinciden.");
      return;
    }

    setConfirmDialogOpen(true);
  };

  const handleConfirmUpdate = async () => {
    if (!activeChallenge) return;
    setSubmitting(true);
    setErrorMessage(null);
    const challengeTrack = activeChallenge.track;

    try {
      await changeInitialPassword(activeChallenge.transientToken, newPassword);
      setNewPassword("");
      setConfirmPassword("");
      setConfirmDialogOpen(false);
      clearPendingAuthChallenge();
      setCompletedTrack(challengeTrack);
    } catch (error) {
      setConfirmDialogOpen(false);
      setErrorMessage(
        mapRegistrationApiErrorMessage(
          error,
          "No fue posible actualizar tu contraseña temporal. Inicia sesión nuevamente e intenta de nuevo.",
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthSplitShell
      activeTrack={
        completedTrack === "participant" || activeChallenge?.track === "participant"
          ? "participant"
          : "company"
      }
      badgeLabel="Seguridad inicial obligatoria"
      panelTitle="Define una contraseña personal antes de ingresar"
      panelDescription="Por política institucional UAM Connect, las credenciales temporales emitidas al aprobar una cuenta deben reemplazarse antes de acceder al portal."
      backHref={returnHref}
      backLabel="Volver al acceso"
      formTitle={
        completedTrack
          ? "Contraseña definitiva guardada"
          : "Cambio obligatorio de contraseña temporal"
      }
      formDescription={
        completedTrack
          ? "Ya puedes ingresar normalmente con tu contraseña nueva."
          : "Al guardar tu contraseña definitiva, las credenciales temporales quedarán anuladas de inmediato."
      }
    >
      {completedTrack ? (
        <div className="space-y-5 rounded-2xl border border-[#17694A]/25 bg-[#E9F5EE] p-6">
          <div className="flex items-start gap-3 text-[#17694A]">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1 space-y-1.5 wrap-break-word">
              <h2 className="text-lg font-bold">
                Actualización completada con éxito
              </h2>
              <p className="text-sm leading-relaxed text-[#142E38]">
                Tu nueva contraseña está activa y el sistema invalidó cualquier
                token previo. Inicia sesión nuevamente para ingresar a tu panel.
              </p>
            </div>
          </div>

          <Button asChild size="lg" className="w-full sm:w-auto">
            <Link href={returnHref}>Iniciar sesión con mi nueva contraseña</Link>
          </Button>
        </div>
      ) : !activeChallenge ? (
        <div className="space-y-4 rounded-2xl border border-[#D9822B]/35 bg-[#FFF4D9] p-5 text-sm text-[#825500]">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1 space-y-1 wrap-break-word">
              <h2 className="font-bold">
                No hay un cambio de contraseña temporal activo en esta pestaña
              </h2>
              <p className="text-xs leading-relaxed">
                Por seguridad, la autorización temporal solo vive en memoria
                durante el intento de ingreso. Vuelve a iniciar sesión con tu
                contraseña temporal para continuar.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button asChild size="sm">
              <Link href="/company-login">Acceso para empresas</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/login">Acceso participante</Link>
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex items-center gap-2.5 rounded-2xl border border-[#BCE3E8] bg-[#E7F6F6] px-4 py-3 text-xs font-semibold text-[#073F4B]">
            <LockKeyhole className="h-4 w-4 shrink-0 text-[#007A87]" aria-hidden="true" />
            <span className="min-w-0 flex-1 wrap-break-word">Cuenta autenticada temporalmente: {activeChallenge.email}</span>
          </div>

          <SharedReviewNotice visible={Boolean(activeChallenge.sharedReviewAccount)} />

          {errorMessage ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-[#B33232]/25 bg-[#FDEEEE] p-3.5 text-sm text-[#B33232]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1 wrap-break-word">{errorMessage}</span>
            </div>
          ) : null}

          <form onSubmit={handleOpenConfirm} noValidate className="space-y-4">
            <PasswordStrengthField
              id="force-new-password"
              label="Nueva contraseña definitiva"
              value={newPassword}
              onChange={setNewPassword}
              showStrengthMeter
              disabled={submitting}
            />

            <PasswordStrengthField
              id="force-confirm-password"
              label="Confirmar nueva contraseña"
              value={confirmPassword}
              onChange={setConfirmPassword}
              placeholder="Repite tu contraseña definitiva"
              disabled={submitting}
            />

            <Button type="submit" size="lg" disabled={submitting} className="w-full">
              {submitting
                ? "Guardando contraseña..."
                : "Actualizar contraseña definitiva"}
            </Button>
          </form>
        </div>
      )}

      {confirmDialogOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="force-confirm-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#073F4B]/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md space-y-4 rounded-3xl border border-[#D8E3E6] bg-white p-6 shadow-xl">
            <h2
              id="force-confirm-dialog-title"
              className="text-lg font-bold text-[#073F4B]"
            >
              ¿Confirmar cambio obligatorio de contraseña?
            </h2>
            <p className="text-sm leading-relaxed text-[#566D77]">
              Tu contraseña temporal dejará de funcionar de inmediato y deberás
              iniciar sesión nuevamente con la clave nueva.
            </p>
            <div className="flex flex-wrap justify-end gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={() => setConfirmDialogOpen(false)}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                loading={submitting}
                onClick={() => void handleConfirmUpdate()}
              >
                Confirmar y actualizar
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </AuthSplitShell>
  );
}
