"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, Lock, Mail } from "lucide-react";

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
import { LoginChallengeAction } from "./login-challenge-action";
import { PublicLoginFrame } from "./public-login-frame";
import styles from "./public-login.module.css";

export interface AuthLoginViewProps {
  track: AuthPortalTrack;
}

interface TrackCopyConfig {
  eyebrow: string;
  formSubtitle: string;
  emailPlaceholder: string;
  registerQuestion: string;
  registerLabel: string;
  registerHref: string;
}

const TRACK_COPY: Record<AuthPortalTrack, TrackCopyConfig> = {
  participant: {
    eyebrow: "Bienvenido de nuevo",
    formSubtitle: "Acceso para estudiantes y egresados de la UAM.",
    emailPlaceholder: "Tu correo electrónico",
    registerQuestion: "¿Aún no tienes cuenta?",
    registerLabel: "Regístrate.",
    registerHref: "/register",
  },
  company: {
    eyebrow: "ESPACIO EMPRESA",
    formSubtitle: "Acceso para la gestión de oportunidades y talento.",
    emailPlaceholder: "Tu correo de empresa",
    registerQuestion: "¿Tu empresa aún no es parte?",
    registerLabel: "Solicita el registro.",
    registerHref: "/company-register",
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
    <PublicLoginFrame track={track}>
      <div className={styles.formIntro}>
        <p className={styles.eyebrow}>{copy.eyebrow}</p>
        <h1 id="auth-login-heading" className={styles.formTitle}>
          Inicia sesión en <span>UAM Connect</span>
        </h1>
        <p className={styles.subtitle}>{copy.formSubtitle}</p>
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
        className={styles.fields}
        aria-busy={isBusy}
      >
        <div className={cn("space-y-1.5", styles.field)}>
          <Label htmlFor={identifierId} className={styles.fieldLabel}>
            {!useCif && <Mail aria-hidden="true" />}
            {useCif ? "CIF" : "Correo electrónico"}
          </Label>
          <Input
            ref={identifierInput}
            id={identifierId}
            name={useCif ? "cif" : "email"}
            type={useCif ? "text" : "email"}
            inputMode={useCif ? "numeric" : "email"}
            autoComplete={useCif ? "username" : "email"}
            required
            placeholder={useCif ? "Tu CIF de ocho dígitos" : copy.emailPlaceholder}
            className={cn("border-[#82949B]", styles.input)}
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

        <div className={cn("space-y-1.5", styles.field)}>
          <Label htmlFor={passwordId} className={styles.fieldLabel}>
            <Lock aria-hidden="true" />
            Contraseña
          </Label>
          <div className="relative">
            <Input
              ref={passwordInput}
              id={passwordId}
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              placeholder="Ingresa tu contraseña"
              className={cn("border-[#82949B] pr-12", styles.input)}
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
              className={cn("absolute right-1 inline-flex max-w-[40%] cursor-pointer items-center justify-center rounded-[6px] text-[#566D77] transition-colors hover:bg-[#E7F6F6] hover:text-[#007985] focus-visible:ring-2 focus-visible:ring-[#0099A8] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50", styles.visibility)}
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
            className={cn("rounded-sm py-0.5 text-sm text-[#007A87] underline-offset-4 transition-colors hover:text-[#142E38] hover:underline focus-visible:ring-2 focus-visible:ring-[#0099A8] focus-visible:outline-none", styles.recovery)}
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
          className={cn("mt-1 w-full px-3 transition-none disabled:text-[#354C56] motion-reduce:active:translate-y-0 sm:whitespace-normal lg:px-6", styles.submit)}
        >
          Iniciar sesión
          {!isBusy && <ArrowRight className="size-5" aria-hidden="true" />}
        </Button>
      </form>
      <noscript>
        <p className="mt-2 text-sm text-uam-muted">
          Habilita JavaScript para iniciar sesión.
        </p>
      </noscript>

      <p className={styles.register}>
        <span>{copy.registerQuestion}</span> <Link href={copy.registerHref}>{copy.registerLabel}</Link>
      </p>
    </PublicLoginFrame>
  );
}
