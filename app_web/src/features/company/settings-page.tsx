"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Bell, BookOpen, ChevronRight, CircleHelp, LogOut, ShieldCheck } from "lucide-react";

import { CompanyContentLoading, CompanyPageHeader, focusCompanyFragment } from "@/components/layout/company-workspace";
import { ErrorState } from "@/components/shared/error-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSession } from "@/features/auth/context/session-provider";
import { PasswordStrengthField } from "@/features/auth/components/password-strength-field";
import { SharedReviewNotice } from "@/features/auth/components/shared-review-notice";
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
      <div className="company-workspace">
        <CompanyPageHeader section="settings" title="Configuración y seguridad"
          description="Elige qué avisos recibir, cambia tu contraseña o consulta las opciones de tu cuenta."
        />

        <div className="company-settings-grid">
          <section className="company-panel company-settings-section" aria-labelledby="company-prefs-heading">
            <div className="company-section-heading">
              <Bell aria-hidden="true" />
              <h2 id="company-prefs-heading" className="company-section-title">Preferencias de notificación</h2>
            </div>

            {prefsLoading ? (
              <CompanyContentLoading title="Cargando preferencias empresariales…" />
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
                <fieldset className="company-setting-options" disabled={prefsSaving || prefsNeedsCheck}>
                  <legend className="sr-only">Canales de avisos empresariales</legend>
                  <label className="company-setting-option">
                    <input
                      type="checkbox"
                      checked={prefs.newApplicants}
                      onChange={(e) => {
                        setPrefs({ ...prefs, newApplicants: e.target.checked });
                        setPrefsNotice("");
                      }}
                      className="size-4 shrink-0 accent-primary"
                    />
                    <span>Avisarme cuando reciba nuevas postulaciones</span>
                  </label>
                  <label className="company-setting-option">
                    <input
                      type="checkbox"
                      checked={prefs.jobApproval}
                      onChange={(e) => {
                        setPrefs({ ...prefs, jobApproval: e.target.checked });
                        setPrefsNotice("");
                      }}
                      className="size-4 shrink-0 accent-primary"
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

          <section className="company-panel company-settings-section" aria-labelledby="company-security-heading">
            <div className="company-section-heading">
              <ShieldCheck aria-hidden="true" />
              <h2 id="company-security-heading" className="company-section-title">
                Seguridad y cambio de contraseña
              </h2>
            </div>

            <SharedReviewNotice visible={Boolean(user?.sharedReviewAccount)} className="mb-3" />

            {!passwordStepVerified ? (
              <form
                onSubmit={(event) => void handleVerifyCurrentPassword(event)}
                noValidate
                className="grid gap-3"
              >
                <p className="text-sm text-uam-muted">
                  <strong className="text-uam-heading">Paso 1 de 2.</strong> Verifica tu contraseña actual antes de definir una nueva.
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
                  <strong className="text-uam-heading">Paso 2 de 2.</strong> Define tu nueva contraseña segura.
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

        <section id="ayuda" ref={focusCompanyFragment} tabIndex={-1} className="company-panel company-help" aria-labelledby="company-help-heading">
          <div className="company-help__introduction">
            <div className="company-section-heading">
              <CircleHelp aria-hidden="true" />
              <h2 id="company-help-heading" className="company-section-title">Ayuda y privacidad</h2>
            </div>
            <p className="text-sm text-uam-muted">
              Consulta la guía para empresas o revisa cómo se protegen los datos de reclutamiento.
            </p>
            <p className="company-form-note">
              <strong className="block text-uam-heading">Sesión activa</strong>
              <span className="block">{user?.email}</span>
              Tu sesión es privada en esta pestaña. Los CV solo están disponibles mediante descarga autorizada.
            </p>
          </div>
          <div className="company-help__resources">
            <Link href="/company-onboarding" className="company-help__link">
              <BookOpen aria-hidden="true" /> Revisar presentación inicial <ChevronRight aria-hidden="true" />
            </Link>
            <Link href="/privacidad" className="company-help__link">
              <ShieldCheck aria-hidden="true" /> Aviso de privacidad <ChevronRight aria-hidden="true" />
            </Link>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={isSigningOut}
              onClick={() => void signOut("logged_out")}
            >
              <LogOut aria-hidden="true" /> Cerrar sesión
            </Button>
          </div>
        </section>
      </div>
  );
}
