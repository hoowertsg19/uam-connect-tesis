"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Lock, ShieldCheck } from "lucide-react";

import { CompanyLayout } from "@/components/layout/company-layout";
import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSession } from "@/features/auth/context/session-provider";
import { PasswordStrengthField } from "@/features/auth/components/password-strength-field";
import { evaluatePasswordStrength } from "@/features/auth/utils/validation";
import { normalizeApiError } from "@/lib/api";
import type { CompanyNotificationPreferences } from "@/types/company";

import {
  getCompanyNotificationPreferences,
  updateCompanyNotificationPreferences,
  updateCompanyPassword,
  verifyCurrentCompanyPassword,
} from "./company-api";
import { useCompanySessionGuard } from "./session-guard";

export function CompanySettingsPage() {
  const { user, signOut, isSigningOut } = useSession();
  const guard = useCompanySessionGuard();

  // Notification preferences
  const [basePrefs, setBasePrefs] = useState<CompanyNotificationPreferences | null>(null);
  const [prefs, setPrefs] = useState<CompanyNotificationPreferences | null>(null);
  const [prefsLoading, setPrefsLoading] = useState(true);
  const [prefsError, setPrefsError] = useState<string | null>(null);
  const [prefsSaving, setPrefsSaving] = useState(false);
  const [prefsNotice, setPrefsNotice] = useState("");
  const [prefsNeedsCheck, setPrefsNeedsCheck] = useState(false);
  const prefsBusy = useRef(false);

  // Voluntary password change
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordStepVerified, setPasswordStepVerified] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  const loadPreferences = useCallback(
    async (signal: AbortSignal) => {
      const snapshot = guard.capture();
      if (!snapshot) return;
      setPrefsLoading(true);
      setPrefsError(null);
      try {
        const result = await getCompanyNotificationPreferences(signal);
        if (!guard.isActive(snapshot) || signal.aborted) return;
        setBasePrefs(result);
        setPrefs(result);
        setPrefsNeedsCheck(false);
      } catch (cause) {
        if (!guard.isActive(snapshot) || signal.aborted) return;
        const normalized = normalizeApiError(cause);
        if (!normalized.isAborted) setPrefsError(normalized.message);
      } finally {
        if (guard.isActive(snapshot) && !signal.aborted) setPrefsLoading(false);
      }
    },
    [guard],
  );

  useEffect(() => {
    const controller = new AbortController();
    const task = Promise.resolve().then(() => {
      if (!controller.signal.aborted) void loadPreferences(controller.signal);
    });
    void task;
    return () => controller.abort();
  }, [loadPreferences]);

  const handleSavePreferences = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    if (!prefs || !basePrefs || prefsBusy.current) return;
    const request = guard.beginRequest();
    if (!request) return;
    const { snapshot, signal, finish } = request;

    prefsBusy.current = true;
    setPrefsSaving(true);
    setPrefsError(null);
    setPrefsNotice("");

    try {
      let updated: CompanyNotificationPreferences;
      if (prefsNeedsCheck) {
        updated = await getCompanyNotificationPreferences(signal);
      } else {
        const changes: Partial<CompanyNotificationPreferences> = {};
        if (prefs.newApplicants !== basePrefs.newApplicants) {
          changes.newApplicants = prefs.newApplicants;
        }
        if (prefs.jobApproval !== basePrefs.jobApproval) {
          changes.jobApproval = prefs.jobApproval;
        }
        if (Object.keys(changes).length === 0) {
          setPrefsNotice("No hay cambios pendientes por guardar.");
          return;
        }
        try {
          updated = await updateCompanyNotificationPreferences(changes, signal);
        } catch (cause) {
          const normalized = normalizeApiError(cause);
          if (
            normalized.isAborted ||
            normalized.status === 400 ||
            normalized.status === 401 ||
            normalized.status === 403
          ) {
            throw normalized;
          }
          setPrefsNeedsCheck(true);
          updated = await getCompanyNotificationPreferences(signal);
        }
      }
      if (!guard.isActive(snapshot)) return;
      setBasePrefs(updated);
      setPrefs(updated);
      setPrefsNeedsCheck(false);
      setPrefsNotice("Preferencias empresariales guardadas.");
    } catch (cause) {
      if (!guard.isActive(snapshot)) return;
      setPrefsError(normalizeApiError(cause).message);
    } finally {
      finish();
      prefsBusy.current = false;
      if (guard.isActive(snapshot)) setPrefsSaving(false);
    }
  };

  const handleVerifyCurrentPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);
    if (!currentPassword.trim()) {
      setPasswordError("Ingresa tu contraseña actual para verificar tu identidad.");
      return;
    }
    const request = guard.beginRequest();
    if (!request) return;
    const { snapshot, signal, finish } = request;
    setPasswordBusy(true);
    try {
      await verifyCurrentCompanyPassword(currentPassword, signal);
      if (!guard.isActive(snapshot)) return;
      setPasswordStepVerified(true);
    } catch (cause) {
      if (!guard.isActive(snapshot)) return;
      setPasswordError(normalizeApiError(cause).message);
    } finally {
      finish();
      if (guard.isActive(snapshot)) setPasswordBusy(false);
    }
  };

  const handleUpdatePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!evaluatePasswordStrength(newPassword).isValid) {
      setPasswordError(
        "La nueva contraseña debe tener al menos 8 caracteres, una mayúscula, un número y un símbolo.",
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("La confirmación no coincide con la nueva contraseña.");
      return;
    }
    if (newPassword === currentPassword) {
      setPasswordError("La nueva contraseña debe ser diferente a la actual.");
      return;
    }

    const request = guard.beginRequest();
    if (!request) return;
    const { snapshot, signal, finish } = request;
    setPasswordBusy(true);
    try {
      await updateCompanyPassword({ currentPassword, newPassword }, signal);
      if (!guard.isActive(snapshot)) return;
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordStepVerified(false);
      setPasswordSuccess(
        "Contraseña actualizada correctamente. Por seguridad, cerraremos esta sesión para que ingreses con tu nueva clave.",
      );
      await signOut(
        "revoked",
        "Tu contraseña se actualizó. Inicia sesión con tu nueva contraseña.",
      );
    } catch (cause) {
      if (!guard.isActive(snapshot)) return;
      setPasswordError(normalizeApiError(cause).message);
    } finally {
      finish();
      if (guard.isActive(snapshot)) setPasswordBusy(false);
    }
  };

  return (
    <CompanyLayout activeItem="settings" section="Configuración">
      <div className="company-workspace">
        <header className="grid gap-1">
          <p className="text-xs font-semibold text-primary uppercase">
            Espacio empresa / Configuración
          </p>
          <h1 className="text-2xl font-bold text-[#073F4B] sm:text-3xl">
            Configuración y seguridad
          </h1>
          <p className="text-sm text-uam-muted">
            Administra los avisos de reclutamiento, cambia tu contraseña y revisa tu sesión.
          </p>
        </header>

        <div className="grid gap-5 lg:grid-cols-2">
          <section className="company-panel grid content-start gap-4" aria-labelledby="company-prefs-heading">
            <h2 id="company-prefs-heading" className="text-base font-bold text-[#073F4B]">
              Preferencias de notificación
            </h2>

            {prefsLoading ? (
              <LoadingState title="Cargando preferencias empresariales..." />
            ) : prefsError && !prefs ? (
              <ErrorState
                title="No pudimos cargar las preferencias"
                description={prefsError}
                onRetry={() => {
                  const controller = new AbortController();
                  void loadPreferences(controller.signal);
                }}
              />
            ) : prefs ? (
              <form onSubmit={(event) => void handleSavePreferences(event)} className="grid gap-4">
                <p className="text-sm text-uam-muted">
                  Estas preferencias se aplican a los próximos avisos de tu organización.
                </p>
                <fieldset className="grid gap-3" disabled={prefsSaving || prefsNeedsCheck}>
                  <legend className="sr-only">Canales de avisos empresariales</legend>
                  <label className="flex min-h-11 items-start gap-3 text-sm">
                    <input
                      type="checkbox"
                      checked={prefs.newApplicants}
                      onChange={(e) => {
                        setPrefs({ ...prefs, newApplicants: e.target.checked });
                        setPrefsNotice("");
                      }}
                      className="mt-1 size-4 shrink-0 accent-primary"
                    />
                    <span>Avisarme cuando reciba nuevas postulaciones</span>
                  </label>
                  <label className="flex min-h-11 items-start gap-3 text-sm">
                    <input
                      type="checkbox"
                      checked={prefs.jobApproval}
                      onChange={(e) => {
                        setPrefs({ ...prefs, jobApproval: e.target.checked });
                        setPrefsNotice("");
                      }}
                      className="mt-1 size-4 shrink-0 accent-primary"
                    />
                    <span>Avisarme sobre aprobación o rechazo institucional de vacantes</span>
                  </label>
                </fieldset>

                {prefsError && (
                  <p role="alert" className="text-sm text-destructive">
                    {prefsError}
                  </p>
                )}
                {prefsNotice && (
                  <p role="status" aria-live="polite" className="text-sm text-uam-success">
                    {prefsNotice}
                  </p>
                )}

                <div>
                  <Button type="submit" loading={prefsSaving}>
                    {prefsNeedsCheck
                      ? "Consultar preferencias guardadas"
                      : "Guardar preferencias"}
                  </Button>
                </div>
              </form>
            ) : null}
          </section>

          <section className="company-panel grid content-start gap-4" aria-labelledby="company-security-heading">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-5 text-primary" aria-hidden="true" />
              <h2 id="company-security-heading" className="text-base font-bold text-[#073F4B]">
                Seguridad y cambio de contraseña
              </h2>
            </div>

            {!passwordStepVerified ? (
              <form
                onSubmit={(event) => void handleVerifyCurrentPassword(event)}
                noValidate
                className="grid gap-3"
              >
                <p className="text-sm text-uam-muted">
                  Paso 1 de 2: verifica tu contraseña actual antes de definir una nueva.
                </p>
                <div className="grid gap-1.5">
                  <Label htmlFor="current-company-password">Contraseña actual</Label>
                  <Input
                    id="current-company-password"
                    type="password"
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    disabled={passwordBusy}
                    required
                  />
                </div>
                {passwordError && (
                  <p role="alert" className="text-sm text-destructive">
                    {passwordError}
                  </p>
                )}
                {passwordSuccess && (
                  <p role="status" aria-live="polite" className="text-sm text-uam-success">
                    {passwordSuccess}
                  </p>
                )}
                <div>
                  <Button type="submit" variant="secondary" loading={passwordBusy}>
                    Verificar contraseña actual
                  </Button>
                </div>
              </form>
            ) : (
              <form
                onSubmit={(event) => void handleUpdatePassword(event)}
                noValidate
                className="grid gap-3"
              >
                <p className="text-sm text-uam-muted">
                  Paso 2 de 2: define tu nueva contraseña segura.
                </p>
                <PasswordStrengthField
                  id="new-company-password"
                  label="Nueva contraseña"
                  value={newPassword}
                  onChange={setNewPassword}
                  disabled={passwordBusy}
                />
                <div className="grid gap-1.5">
                  <Label htmlFor="confirm-company-password">Confirmar nueva contraseña</Label>
                  <Input
                    id="confirm-company-password"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    disabled={passwordBusy}
                    required
                  />
                </div>
                {passwordError && (
                  <p role="alert" className="text-sm text-destructive">
                    {passwordError}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={passwordBusy}
                    onClick={() => {
                      setPasswordStepVerified(false);
                      setNewPassword("");
                      setConfirmPassword("");
                      setPasswordError(null);
                    }}
                  >
                    Cancelar
                  </Button>
                  <Button type="submit" loading={passwordBusy}>
                    Actualizar contraseña
                  </Button>
                </div>
              </form>
            )}
          </section>
        </div>

        <section id="ayuda" className="company-panel grid gap-3" aria-labelledby="company-help-heading">
          <div className="flex items-center gap-2">
            <Lock className="size-4 text-primary" aria-hidden="true" />
            <h2 id="company-help-heading" className="text-base font-bold text-[#073F4B]">
              Cuenta, privacidad y ayuda
            </h2>
          </div>
          <p className="text-sm text-uam-muted">
            Cuenta activa: <strong className="text-[#142E38]">{user?.email}</strong> · Sesión
            aislada por pestaña (D02). Los CV de postulantes se consultan únicamente mediante
            descarga autorizada privada.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/company-onboarding">Revisar presentación inicial</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/privacidad">Aviso de privacidad</Link>
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={isSigningOut}
              onClick={() => void signOut("logged_out")}
            >
              Cerrar sesión
            </Button>
          </div>
        </section>
      </div>
    </CompanyLayout>
  );
}
