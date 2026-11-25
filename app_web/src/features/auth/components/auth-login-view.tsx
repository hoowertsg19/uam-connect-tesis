"use client";

import { LoginChallengeAction } from "./login-challenge-action";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Eye, EyeOff, Lock } from "lucide-react";

import { InstitutionalFooter } from "@/components/layout/institutional-footer";
import { PublicHeader, SkipToMainLink } from "@/components/layout/public-header";
import { BrandLogo } from "@/components/shared/brand-logo";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { AuthPortalTrack, SessionTerminationReason } from "@/types/api";

import {
  isRoleAllowedInTrack,
  resolveDashboardPathForRole,
} from "../api/auth-api";
import {
  getTerminationMessageForReason,
  useSession,
} from "../context/session-provider";

export interface AuthLoginViewProps {
  track: AuthPortalTrack;
}

interface TrackCopyConfig {
  eyebrow: string;
  panelTitle: string;
  panelDescription: string;
  formTitle: string;
  formSubtitle: string;
  emailPlaceholder: string;
  registerPrompt: string;
  registerHref: string;
  logoVariant: "jaguar" | "business";
  headerTrack: "participant" | "company";
}

const TRACK_COPY: Record<AuthPortalTrack, TrackCopyConfig> = {
  participant: {
    eyebrow: "ESTUDIANTES Y EGRESADOS",
    panelTitle: "Tu próximo capítulo empieza contigo.",
    panelDescription:
      "Conecta tus conocimientos con nuevas oportunidades. Tu perfil y tus postulaciones, siempre a mano.",
    formTitle: "Te damos la bienvenida",
    formSubtitle: "Ingresa y continúa construyendo tu futuro.",
    emailPlaceholder: "Tu correo electrónico",
    registerPrompt: "¿Aún no tienes cuenta? Regístrate.",
    registerHref: "/register",
    logoVariant: "jaguar",
    headerTrack: "participant",
  },
  company: {
    eyebrow: "ESPACIO EMPRESA",
    panelTitle: "El próximo talento de tu equipo está aquí.",
    panelDescription:
      "Publica oportunidades, revisa candidatos y acompaña el crecimiento del talento UAM.",
    formTitle: "Te damos la bienvenida",
    formSubtitle: "Ingresa a tu espacio de gestión empresarial.",
    emailPlaceholder: "Correo de tu empresa",
    registerPrompt: "¿Tu empresa aún no es parte? Solicita el registro.",
    registerHref: "/company-register",
    logoVariant: "business",
    headerTrack: "company",
  },
};

const VALID_URL_REASONS: ReadonlySet<SessionTerminationReason> = new Set([
  "logged_out",
  "expired",
  "revoked",
  "disabled",
  "password_change_required",
  "email_verification_required",
  "registration_review_required",
  "storage_unavailable",
]);

const BASIC_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CIF_PATTERN = /^[0-9]{8}$/;
const SESSION_NOTICE = "Tu sesión web es privada e independiente en cada pestaña.";

const subscribeHydration = () => () => {};

const subscribeLocation = (onStoreChange: () => void) => {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("popstate", onStoreChange);
  return () => window.removeEventListener("popstate", onStoreChange);
};

function readReasonFromLocation(): SessionTerminationReason | null {
  if (typeof window === "undefined") return null;
  const rawReason = new URLSearchParams(window.location.search).get("reason");
  if (rawReason && VALID_URL_REASONS.has(rawReason as SessionTerminationReason)) {
    return rawReason as SessionTerminationReason;
  }
  return null;
}

export function AuthLoginView({ track }: AuthLoginViewProps) {
  const router = useRouter();
  const {
    status,
    user,
    terminationReason,
    terminationMessage,
    signIn,
    clearTerminationNotice,
  } = useSession();

  const copy = TRACK_COPY[track];
  const cifEnabled = track === "participant" && process.env.NEXT_PUBLIC_PARTICIPANT_CIF_LOGIN === "true";
  const [useEmail, setUseEmail] = React.useState(false);
  const useCif = cifEnabled && !useEmail;
  const identifierId = React.useId();
  const passwordId = React.useId();
  const identifierInput = React.useRef<HTMLInputElement>(null);
  const passwordInput = React.useRef<HTMLInputElement>(null);

  const [identifier, setIdentifier] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [identifierError, setIdentifierError] = React.useState<string | null>(null);
  const [passwordError, setPasswordError] = React.useState<string | null>(null);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [submitErrorTone, setSubmitErrorTone] = React.useState<"error" | "warning">("error");
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [urlReasonDismissed, setUrlReasonDismissed] = React.useState(false);

  const rawUrlReason = React.useSyncExternalStore(
    subscribeLocation,
    readReasonFromLocation,
    () => null,
  );
  const urlReason = urlReasonDismissed ? null : rawUrlReason;

  // Si la pestaña ya restauró sesión autorizada para este mismo portal, redirige al destino protegido.
  React.useEffect(() => {
    if (status !== "authenticated" || !user) return;
    if (!isRoleAllowedInTrack(user.role, track)) return;
    const dashboardPath = resolveDashboardPathForRole(user.role);
    if (dashboardPath) {
      router.replace(dashboardPath);
    }
  }, [router, status, track, user]);

  const effectiveNoticeReason = terminationReason ?? urlReason;
  const effectiveNoticeMessage =
    terminationMessage ?? getTerminationMessageForReason(urlReason);

  const activeOtherPortalPath =
    status === "authenticated" && user && !isRoleAllowedInTrack(user.role, track)
      ? resolveDashboardPathForRole(user.role)
      : null;

  const isHydrated = React.useSyncExternalStore(
    subscribeHydration,
    () => true,
    () => false,
  );
  const isBusy = isSubmitting;
  const controlsDisabled = !isHydrated || isBusy;

  const switchIdentifier = () => {
    setUseEmail(useCif);
    setIdentifier("");
    setIdentifierError(null);
    setSubmitError(null);
    identifierInput.current?.focus();
  };

  const validateFields = () => {
    const value = identifier.trim();
    const identifierIsValid = (useCif ? CIF_PATTERN : BASIC_EMAIL_PATTERN).test(value);

    if (!identifierIsValid) {
      setIdentifierError(useCif
        ? "Ingresa tu CIF de ocho dígitos."
        : !value ? "Ingresa tu correo electrónico." : "Ingresa un correo electrónico con formato válido.");
    } else {
      setIdentifierError(null);
    }

    if (!password) {
      setPasswordError("Ingresa tu contraseña.");
    } else {
      setPasswordError(null);
    }

    if (!identifierIsValid) return identifierInput;
    return password ? null : passwordInput;
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (controlsDisabled) return;

    clearTerminationNotice();
    setUrlReasonDismissed(true);
    setSubmitError(null);

    const invalidInput = validateFields();
    if (invalidInput) {
      requestAnimationFrame(() => invalidInput.current?.focus());
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await signIn(track, {
        ...(useCif ? { cif: identifier.trim() } : { email: identifier.trim() }),
        password,
      });

      if (!result.ok) {
        const useWarningTone =
          result.blockReason === "password_change_required" ||
          result.blockReason === "email_verification_required" ||
          result.blockReason === "registration_review_required";
        setSubmitErrorTone(useWarningTone ? "warning" : "error");
        setSubmitError(result.message);
        return;
      }

      const targetPath = resolveDashboardPathForRole(result.user.role);
      if (targetPath) {
        router.replace(targetPath);
      } else {
        setSubmitErrorTone("error");
        setSubmitError("Esta cuenta no tiene un portal asignado en UAM Connect Web.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[#FBFDFD]">
      <SkipToMainLink />
      <PublicHeader
        activeTrack={copy.headerTrack}
        backHref="/role-selection"
        backLabel="Cambiar rol"
        logoVariant={track === "company" ? "business" : "connect"}
      />

      <main id="main-content" tabIndex={-1} className="flex flex-1 items-start py-5 wrap-anywhere sm:py-8 lg:items-center lg:py-12">
        <div className="mx-auto w-full max-w-[1184px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-[minmax(0,512px)_minmax(0,432px)] lg:justify-between lg:gap-12 xl:gap-20">
            {/* Panel de identidad institucional (Figma V2 83:429 / 83:453) */}
            <aside
              aria-label="Identidad institucional de acceso"
              className="uam-editorial-grid relative hidden overflow-hidden rounded-[24px] border border-[#0F5563] p-10 text-white shadow-[0_14px_34px_rgba(7,63,75,0.12)] lg:block"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-24 -right-24 size-[260px] rounded-full bg-[radial-gradient(circle,rgba(14,216,221,0.16)_0%,rgba(7,63,75,0)_72%)]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-24 -left-20 size-[280px] rounded-full border border-[#8FE9EC]/14"
              />

              <div className="relative z-10 flex flex-col gap-6 lg:min-h-[420px] lg:justify-between">
                <div className="space-y-6">
                  <div
                    className={cn(
                      "inline-flex items-center justify-center rounded-[18px] bg-[#F0FAFB] shadow-[0_10px_24px_rgba(3,29,36,0.2)]",
                      track === "participant" ? "p-3.5 sm:p-4" : "px-5 py-3.5",
                    )}
                  >
                    <BrandLogo
                      variant={copy.logoVariant}
                      className={
                        track === "participant"
                          ? "w-20 sm:w-24"
                          : "w-[158px] sm:w-[194px]"
                      }
                      priority
                    />
                  </div>

                  <div className="space-y-3">
                    <h2 className="text-2xl leading-[1.2] font-bold tracking-[-0.02em] text-white sm:text-[2rem] sm:leading-[1.16]">
                      {copy.panelTitle}
                    </h2>
                    <p className="text-sm leading-relaxed text-[#CBE9EA] sm:text-base">
                      {copy.panelDescription}
                    </p>
                  </div>
                </div>

                <div className="inline-flex items-start gap-2.5 rounded-[12px] border border-[#BAE6E8]/40 bg-white px-4 py-3 text-xs leading-relaxed font-medium text-[#073F4B] shadow-sm">
                  <Lock
                    className="mt-0.5 size-4 shrink-0 text-[#007985]"
                    aria-hidden="true"
                  />
                  <span>{SESSION_NOTICE}</span>
                </div>
              </div>
            </aside>

            {/* Formulario accesible AUTH-02 / AUTH-03 */}
            <section
              aria-labelledby="auth-login-heading"
              className="mx-auto w-full max-w-[432px] lg:mx-0"
            >
              <div className="space-y-2">
                <p className="text-xs font-semibold tracking-[0.08em] text-[#007985] uppercase">
                  {copy.eyebrow}
                </p>
                <h1
                  id="auth-login-heading"
                  className="text-2xl leading-tight font-semibold tracking-[-0.015em] text-[#142E38] sm:text-[1.625rem]"
                >
                  {copy.formTitle}
                </h1>
                <p className="text-sm leading-relaxed text-[#566D77]">
                  {copy.formSubtitle}
                </p>
              </div>

              {activeOtherPortalPath && user && (
                <Alert variant="info" className="mt-5">
                  <div className="flex flex-1 flex-col gap-2">
                    <p className="text-xs sm:text-sm">
                      Tienes una sesión activa en esta pestaña ({user.email}). Si
                      inicias sesión aquí, se reemplazará la sesión de esta pestaña sin
                      afectar otras pestañas.
                    </p>
                    <div className="min-w-0">
                      <Button asChild variant="secondary" size="sm" className="sm:whitespace-normal">
                        <Link href={activeOtherPortalPath}>
                          <span>Ir a mi portal autorizado</span>
                          <ArrowRight className="size-3.5" aria-hidden="true" />
                        </Link>
                      </Button>
                    </div>
                  </div>
                </Alert>
              )}

              {effectiveNoticeMessage && !submitError && (
                <Alert
                  variant={
                    effectiveNoticeReason === "logged_out" ? "info" : "warning"
                  }
                  className="mt-5"
                >
                  <p className="text-xs sm:text-sm">{effectiveNoticeMessage}</p>
                </Alert>
              )}

              <form
                method="post"
                action={track === "company" ? "/company-login" : "/login"}
                onSubmit={handleSubmit}
                noValidate
                className="mt-6 space-y-4"
                aria-busy={isBusy}
              >
                <div className="space-y-1.5">
                  <Label htmlFor={identifierId}>{useCif ? "CIF" : "Correo electrónico"}</Label>
                  <Input
                    ref={identifierInput}
                    id={identifierId}
                    name={useCif ? "cif" : "email"}
                    type={useCif ? "text" : "email"}
                    inputMode={useCif ? "numeric" : "email"}
                    autoComplete={useCif ? "username" : "email"}
                    required
                    placeholder={useCif ? "Tu CIF de ocho dígitos" : copy.emailPlaceholder}
                    className="border-[#82949B]"
                    value={identifier}
                    disabled={controlsDisabled}
                    aria-invalid={Boolean(identifierError)}
                    aria-describedby={identifierError ? `${identifierId}-error` : undefined}
                    onChange={(event) => {
                      setIdentifier(event.target.value);
                      if (identifierError) setIdentifierError(null);
                      if (submitError) setSubmitError(null);
                    }}
                  />
                  {identifierError && (
                    <p
                      id={`${identifierId}-error`}
                      role="alert"
                      className="text-xs font-medium text-[#B33232]"
                    >
                      {identifierError}
                    </p>
                  )}
                  {cifEnabled && (
                    <Button type="button" variant="link" className="h-auto whitespace-normal px-0 py-1"
                      disabled={controlsDisabled} onClick={switchIdentifier}>
                      {useCif ? "Usar correo electrónico" : "Usar CIF"}
                    </Button>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor={passwordId}>Contraseña</Label>
                  <div className="relative">
                    <Input
                      ref={passwordInput}
                      id={passwordId}
                      name="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      required
                      placeholder="Ingresa tu contraseña"
                      className="border-[#82949B] pr-12"
                      value={password}
                      disabled={controlsDisabled}
                      aria-invalid={Boolean(passwordError)}
                      aria-describedby={
                        passwordError ? `${passwordId}-error` : undefined
                      }
                      onChange={(event) => {
                        setPassword(event.target.value);
                        if (passwordError) setPasswordError(null);
                        if (submitError) setSubmitError(null);
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      disabled={controlsDisabled}
                      aria-label="Mostrar contraseña"
                      aria-pressed={showPassword}
                      className="absolute inset-y-1 right-1 inline-flex w-10 max-w-[40%] cursor-pointer items-center justify-center rounded-[6px] text-[#566D77] transition-colors hover:bg-[#E7F6F6] hover:text-[#007985] focus-visible:ring-2 focus-visible:ring-[#0099A8] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {showPassword ? (
                        <EyeOff className="size-4" aria-hidden="true" />
                      ) : (
                        <Eye className="size-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {passwordError && (
                    <p
                      id={`${passwordId}-error`}
                      role="alert"
                      className="text-xs font-medium text-[#B33232]"
                    >
                      {passwordError}
                    </p>
                  )}
                </div>

                <div className="flex justify-end">
                  <Link
                    href="/forgot-password"
                    className="rounded-sm px-1 py-0.5 text-sm font-medium text-[#007A87] underline-offset-4 transition-colors hover:text-[#142E38] hover:underline focus-visible:ring-2 focus-visible:ring-[#0099A8] focus-visible:outline-none"
                  >
                    ¿Olvidaste tu contraseña?
                  </Link>
                </div>

                {submitError && (
                  <Alert variant={submitErrorTone}>
                    <div className="flex flex-1 flex-col">
                      <p className="text-xs sm:text-sm">{submitError}</p>
                      <LoginChallengeAction track={track} />
                    </div>
                  </Alert>
                )}

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  loading={isBusy}
                  disabled={controlsDisabled}
                  className="mt-1 w-full px-3 transition-none disabled:text-[#354C56] motion-reduce:active:translate-y-0 sm:whitespace-normal lg:px-6"
                >
                  Iniciar sesión
                </Button>
              </form>
              <noscript>
                <p className="mt-2 text-sm text-uam-muted">
                  Habilita JavaScript para iniciar sesión.
                </p>
              </noscript>

              <div className="mt-6 flex flex-col items-center gap-3 border-t border-[#D8E3E6] pt-5 text-center">
                <Link
                  href={copy.registerHref}
                  className="rounded-sm px-2 py-1 text-sm font-medium text-[#007A87] underline-offset-4 transition-colors hover:text-[#142E38] hover:underline focus-visible:ring-2 focus-visible:ring-[#0099A8] focus-visible:outline-none"
                >
                  {copy.registerPrompt}
                </Link>

                <Link
                  href="/role-selection"
                  className="inline-flex items-center gap-1.5 rounded-sm px-2 py-1 text-xs font-medium text-[#566D77] transition-colors hover:text-[#142E38] focus-visible:ring-2 focus-visible:ring-[#0099A8] focus-visible:outline-none"
                >
                  <ArrowLeft className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Cambiar tipo de cuenta</span>
                </Link>
              </div>
              <p className="mt-5 flex items-start gap-2.5 rounded-xl bg-[#E7F6F6] px-4 py-3 text-xs leading-relaxed font-medium text-[#073F4B] lg:hidden">
                <Lock className="mt-0.5 size-4 shrink-0 text-[#007985]" aria-hidden="true" />
                <span>{SESSION_NOTICE}</span>
              </p>
            </section>
          </div>
        </div>
      </main>

      <InstitutionalFooter />
    </div>
  );
}
