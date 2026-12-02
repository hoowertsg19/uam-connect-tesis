"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { AlertCircle, BadgeCheck, GraduationCap, Info } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  checkInstitutionalCif,
  getRegistrationPersonalOptions,
  registerParticipant,
  type CompleteRegistrationReviewResult,
  type InstitutionalCheckResult,
} from "@/features/auth/api/registration-api";
import { DisclosureInput } from "@/features/participant/personal-disclosure-input";
import { personalLabels, type Disclosure, type SensitiveField } from "@/features/participant/personal-profile-api";
import { useApiRequest } from "@/hooks/use-api-request";
import {
  AuthSplitShell,
  type AuthSplitStepItem,
} from "@/features/auth/components/auth-split-shell";
import { ParticipantOtpStep } from "@/features/auth/components/participant-otp-step";
import { ParticipantReviewStep } from "@/features/auth/components/participant-review-step";
import { PasswordStrengthField } from "@/features/auth/components/password-strength-field";
import { PrivacyConsentField } from "@/features/auth/components/privacy-consent-field";
import { SharedReviewNotice, useAcademicPilotNotice } from "@/features/auth/components/shared-review-notice";
import { useOptionalSession } from "@/features/auth/context/session-provider";
import {
  CIF_REGEX,
  INVALID_INSTITUTIONAL_EMAIL_MESSAGE,
  PASSWORD_POLICY_REGEX,
  UAM_FACULTY_MAJORS,
  isInstitutionalParticipantEmail,
  mapRegistrationApiErrorMessage,
  normalizeCifInput,
  normalizeEmailInput,
} from "@/features/auth/utils/validation";
import type { PublicPrivacyPolicy } from "@/types/api";

type WizardStep = 1 | 2 | 3 | 4;
const disclosureFields = ["ethnicity", "disability"] as const;
const deferredPersonalMessage = "Puedes completar tus datos opcionales desde Mi perfil → Información personal cuando esté disponible.";

const PARTICIPANT_STEPS: readonly AuthSplitStepItem[] = [
  {
    label: "Identificación CIF",
    description: "Validamos tu estatus estudiantil o de egreso UAM.",
  },
  {
    label: "Credenciales y consentimiento",
    description: "Define tu correo, contraseña segura y aviso de privacidad.",
  },
  {
    label: "Verificación de correo",
    description: "Confirma el código OTP de 6 dígitos enviado a tu buzón.",
  },
  {
    label: "Revisión y resultado",
    description: "Verifica tus datos académicos para activar la cuenta.",
  },
];

interface ParticipantRegisterViewProps {
  initialStep?: WizardStep;
  initialReviewToken?: string | null;
  resumeReview?: boolean;
}

export function ParticipantRegisterView({
  initialStep = 1,
  initialReviewToken = null,
  resumeReview = false,
}: ParticipantRegisterViewProps) {
  const session = useOptionalSession();
  const resumedToken =
    resumeReview &&
    session?.pendingAuthChallenge?.kind === "registration_review_ready"
      ? session.pendingAuthChallenge.reviewToken
      : initialReviewToken;

  const [step, setStep] = useState<WizardStep>(
    resumeReview || resumedToken ? 4 : initialStep,
  );

  // Paso 1: CIF
  const [cif, setCif] = useState("");
  const [checkingCif, setCheckingCif] = useState(false);
  const [cifError, setCifError] = useState<string | null>(null);
  const [cifCheckResult, setCifCheckResult] =
    useState<InstitutionalCheckResult | null>(null);
  const [selectedRole, setSelectedRole] = useState<"STUDENT" | "ALUMNI">(
    "STUDENT",
  );
  const [prefillFromRoster, setPrefillFromRoster] = useState(true);

  // Datos adicionales cuando egresado solicita excepción sin padrón previo
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [major, setMajor] = useState("");

  // Paso 2: Credenciales + consentimiento (solo en memoria React)
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [policy, setPolicy] = useState<PublicPrivacyPolicy | null>(null);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [registerError, setRegisterError] = useState<string | null>(null);
  const [submittingRegister, setSubmittingRegister] = useState(false);
  const sharedSession = Boolean(session?.user?.sharedReviewAccount);
  const academicPilot = useAcademicPilotNotice(sharedSession || policy?.status === "academic-pilot");
  const showSharedNotice = sharedSession || policy?.status === "academic-pilot" || academicPilot;
  const { data: personalOptions, execute: loadPersonalOptions, cancel: cancelPersonalOptions } = useApiRequest<Awaited<ReturnType<typeof getRegistrationPersonalOptions>>>();
  const scope = `${session?.sessionEpoch ?? 0}:${cif}:${selectedRole}:${email.trim().toLowerCase()}`;
  const [personalDraft, setPersonalDraft] = useState<{ scope: string; values: Partial<Record<SensitiveField, Disclosure | null>> }>();
  const personalValues = personalDraft?.scope === scope ? personalDraft.values : {};
  const [invalidDisclosure, setInvalidDisclosure] = useState<SensitiveField>();
  const [personalDeferred, setPersonalDeferred] = useState(false);
  useEffect(() => {
    if (step !== 2) return;
    void loadPersonalOptions(getRegistrationPersonalOptions);
    return cancelPersonalOptions;
  }, [step, loadPersonalOptions, cancelPersonalOptions]);

  const clearPersonal = () => {
    setPersonalDraft(undefined);
    setInvalidDisclosure(undefined);
  };
  const returnToCif = () => {
    clearPersonal();
    setStep(1);
  };

  // Pasos 3 y 4
  const [verificationRequestId, setVerificationRequestId] = useState("");
  const [reviewToken, setReviewToken] = useState<string | null>(
    resumedToken ?? null,
  );
  const [directOutcome, setDirectOutcome] =
    useState<CompleteRegistrationReviewResult | null>(null);

  const handleRestart = () => {
    session?.clearPendingAuthChallenge();
    setStep(1);
    setCifError(null);
    setCifCheckResult(null);
    setFirstName("");
    setLastName("");
    setMajor("");
    setPassword("");
    setConfirmPassword("");
    setConsentAccepted(false);
    setRegisterError(null);
    setVerificationRequestId("");
    setReviewToken(null);
    setDirectOutcome(null);
    clearPersonal();
    setPersonalDeferred(false);
  };

  const handleVerifyCif = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCifError(null);
    setCifCheckResult(null);

    const cleanCif = normalizeCifInput(cif);
    setCif(cleanCif);

    if (!CIF_REGEX.test(cleanCif)) {
      setCifError("El CIF institucional debe contener exactamente 8 dígitos.");
      return;
    }

    setCheckingCif(true);
    try {
      const result = await checkInstitutionalCif(cleanCif);
      setCifCheckResult(result);

      if (result.eligible && result.academicStatus) {
        setSelectedRole(result.academicStatus);
        setPrefillFromRoster(true);
        setStep(2);
      } else if (!result.mayRequestAlumniReview) {
        setCifError(
          "Tu CIF no figura en el padrón habilitado para registro directo en UAM Connect.",
        );
      }
    } catch (error) {
      setCifError(
        mapRegistrationApiErrorMessage(
          error,
          "No fue posible validar el CIF ingresado. Verifica el número e intenta de nuevo.",
        ),
      );
    } finally {
      setCheckingCif(false);
    }
  };

  const handleStartAlumniException = () => {
    setSelectedRole("ALUMNI");
    setPrefillFromRoster(false);
    setCifError(null);
    setStep(2);
  };

  const handleRegisterSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setRegisterError(null);

    if (!prefillFromRoster) {
      if (!firstName.trim() || !lastName.trim() || !major.trim()) {
        setRegisterError(
          "Completa tus nombres, apellidos y carrera para solicitar el registro como egresado.",
        );
        return;
      }
    }

    const normalizedEmail = normalizeEmailInput(email);
    if (!isInstitutionalParticipantEmail(normalizedEmail)) {
      setRegisterError(INVALID_INSTITUTIONAL_EMAIL_MESSAGE);
      return;
    }

    if (!PASSWORD_POLICY_REGEX.test(password)) {
      setRegisterError(
        "La contraseña debe tener entre 8 y 128 caracteres, al menos 1 mayúscula, 1 número y 1 símbolo.",
      );
      return;
    }
    if (password !== confirmPassword) {
      setRegisterError("Las contraseñas ingresadas no coinciden.");
      return;
    }

    if (!policy || !policy.registrationAvailable || !policy.version) {
      setRegisterError(
        "El registro requiere que el aviso de privacidad institucional esté vigente y disponible.",
      );
      return;
    }

    if (!consentAccepted) {
      setRegisterError(
        "Debes aceptar el aviso de privacidad institucional para crear tu cuenta.",
      );
      return;
    }

    const personalInformation: Partial<Record<SensitiveField, Disclosure>> = {};
    for (const name of disclosureFields) {
      const value = personalValues[name];
      if (!personalOptions?.enabled || !value) continue;
      if (value.state === "DECLINED") personalInformation[name] = value;
      if (value.state === "DECLARED" && personalOptions.purposes[name]) {
        const text = value.value.trim();
        if (!text) {
          setInvalidDisclosure(name);
          setRegisterError(`Completa el dato de ${personalLabels[name].toLowerCase()} o elige otra opción.`);
          return;
        }
        personalInformation[name] = { state: "DECLARED", value: text };
      }
    }
    setSubmittingRegister(true);
    try {
      const registered = await registerParticipant({
        cif,
        role: selectedRole,
        email: normalizedEmail,
        password,
        prefillFromRoster,
        consentAccepted: true,
        consentVersion: policy.version,
        ...(Object.keys(personalInformation).length ? { personalInformation } : {}),
        ...(prefillFromRoster
          ? {}
          : {
              firstName: firstName.trim(),
              lastName: lastName.trim(),
              major: major.trim(),
            }),
      });
      setPassword("");
      setConfirmPassword("");
      clearPersonal();
      setPersonalDeferred(registered.personalInformationStatus === "DEFERRED");
      setDirectOutcome(null);
      setReviewToken(null);
      setVerificationRequestId(registered.verificationRequestId);
      setStep(3);
    } catch (error) {
      setRegisterError(
        mapRegistrationApiErrorMessage(
          error,
          "No pudimos completar la creación de tu cuenta. Revisa los datos e intenta nuevamente.",
        ),
      );
    } finally {
      setSubmittingRegister(false);
    }
  };

  const stepMeta: Record<WizardStep, { title: string; description: string }> =
    {
      1: {
        title: "Crea tu cuenta de Talento UAM",
        description:
          "Ingresa tu CIF institucional de 8 dígitos para validar tu vínculo con la Universidad Americana.",
      },
      2: {
        title:
          selectedRole === "ALUMNI"
            ? "Credenciales de egresado UAM"
            : "Credenciales de estudiante UAM",
        description:
          "Ingresa tu correo institucional @uamv.edu.ni y define una contraseña segura.",
      },
      3: {
        title: "Verifica tu correo electrónico",
        description:
          "Confirma el código temporal de 6 dígitos para continuar con la revisión de tus datos.",
      },
      4: {
        title: "Revisión académica y resultado",
        description:
          "Confirma tu nombre completo, carrera y estado institucional para activar tu perfil.",
      },
    };

  return (
    <AuthSplitShell
      activeTrack="participant"
      badgeLabel="Registro Talento UAM"
      panelTitle="Conecta tu formación UAM con oportunidades reales"
      panelDescription="Verificamos tu identidad académica mediante el padrón institucional y código OTP para proteger a estudiantes, egresados y empresas aliadas."
      stepIndex={step}
      steps={PARTICIPANT_STEPS}
      backHref="/login"
      backLabel="Volver a acceso participante"
      formTitle={stepMeta[step].title}
      formDescription={stepMeta[step].description}
    >
      <SharedReviewNotice
        visible={showSharedNotice && (step === 1 || step === 2)}
        className="mb-4"
      />
      {step === 1 ? (
        <form onSubmit={handleVerifyCif} noValidate className="space-y-5">
          {cifError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-[#B33232]/25 bg-[#FDEEEE] p-3.5 text-sm text-[#B33232]"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{cifError}</span>
            </div>
          ) : null}

          <div className="space-y-2">
            <label
              htmlFor="register-cif-input"
              className="block text-sm font-semibold text-[#142E38]"
            >
              Número de CIF institucional (8 dígitos)
            </label>
            <Input
              id="register-cif-input"
              inputMode="numeric"
              placeholder="Ej. 24010025"
              maxLength={8}
              value={cif}
              onChange={(event) => setCif(normalizeCifInput(event.target.value))}
              disabled={checkingCif}
              aria-describedby="register-cif-hint"
            />
            <p id="register-cif-hint" className="text-xs text-[#566D77]">
              Tu CIF nos permite determinar automáticamente si ingresas como
              estudiante activo o egresado.
            </p>
          </div>

          {cifCheckResult &&
          !cifCheckResult.eligible &&
          cifCheckResult.mayRequestAlumniReview ? (
            <div className="space-y-3 rounded-2xl border border-[#0099A8]/30 bg-[#E7F6F6] p-4 text-sm text-[#073F4B]">
              <div className="flex items-start gap-2.5">
                <GraduationCap
                  className="mt-0.5 h-5 w-5 shrink-0 text-[#007A87]"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <p className="font-semibold">
                    ¿Eres egresado UAM y tu CIF aún no aparece en el padrón?
                  </p>
                  <p className="text-xs leading-relaxed text-[#142E38]">
                    Puedes iniciar una solicitud como egresado sujeta a revisión
                    y aprobación del equipo institucional UAM Connect.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={handleStartAlumniException}
              >
                Solicitar registro como egresado
              </Button>
            </div>
          ) : null}

          <Button
            type="submit"
            size="lg"
            disabled={checkingCif}
            className="w-full"
          >
            {checkingCif ? "Validando CIF..." : "Validar CIF y continuar"}
          </Button>

          <p className="text-center text-xs text-[#566D77]">
            ¿Ya tienes una cuenta verificada?{" "}
            <Link
              href="/login"
              className="font-semibold text-[#007A87] underline underline-offset-4 hover:text-[#073F4B]"
            >
              Inicia sesión aquí
            </Link>
          </p>
        </form>
      ) : null}

      {step === 2 ? (
        <form onSubmit={handleRegisterSubmit} noValidate className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#BCE3E8] bg-[#E7F6F6] px-4 py-3 text-xs text-[#073F4B]">
            <div className="flex items-center gap-2 font-semibold">
              <BadgeCheck className="h-4 w-4 text-[#007A87]" aria-hidden="true" />
              <span>
                CIF {cif} ·{" "}
                {selectedRole === "STUDENT"
                  ? "Estudiante UAM (aprobación automática tras verificación)"
                  : prefillFromRoster
                    ? "Egresado UAM en padrón (revisión administrativa)"
                    : "Solicitud excepcional de egresado (revisión administrativa)"}
              </span>
            </div>
            <button
              type="button"
              onClick={returnToCif}
              className="font-semibold text-[#007A87] underline underline-offset-4 hover:text-[#073F4B]"
            >
              Cambiar CIF
            </button>
          </div>

          {selectedRole === "ALUMNI" ? (
            <div className="flex items-start gap-2.5 rounded-2xl border border-[#D8E3E6] bg-[#FBFDFD] p-3.5 text-xs leading-relaxed text-[#566D77]">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#007A87]" aria-hidden="true" />
              <span>
                Las cuentas de egresados permanecen en estado{" "}
                <strong className="text-[#142E38]">pendiente de aprobación</strong>{" "}
                hasta que coordinación académica valide tu registro.
              </span>
            </div>
          ) : null}

          {registerError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-[#B33232]/25 bg-[#FDEEEE] p-3.5 text-sm text-[#B33232]"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{registerError}</span>
            </div>
          ) : null}

          {!prefillFromRoster ? (
            <div className="space-y-4 rounded-2xl border border-[#D8E3E6] bg-[#FBFDFD] p-4">
              <p className="text-xs font-semibold text-[#073F4B]">
                Datos académicos para solicitud de egresado
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="alumni-first-name"
                    className="block text-xs font-semibold text-[#142E38]"
                  >
                    Nombres
                  </label>
                  <Input
                    id="alumni-first-name"
                    value={firstName}
                    onChange={(event) => setFirstName(event.target.value)}
                    disabled={submittingRegister}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="alumni-last-name"
                    className="block text-xs font-semibold text-[#142E38]"
                  >
                    Apellidos
                  </label>
                  <Input
                    id="alumni-last-name"
                    value={lastName}
                    onChange={(event) => setLastName(event.target.value)}
                    disabled={submittingRegister}
                    required
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="alumni-major"
                  className="block text-xs font-semibold text-[#142E38]"
                >
                  Carrera de egreso UAM
                </label>
                <select
                  id="alumni-major"
                  value={major}
                  onChange={(event) => setMajor(event.target.value)}
                  disabled={submittingRegister}
                  className="h-11 w-full rounded-xl border border-[#D8E3E6] bg-white px-3.5 text-sm text-[#142E38] focus:border-[#0099A8] focus:outline-none focus:ring-2 focus:ring-[#0099A8]/25"
                >
                  <option value="">Selecciona tu carrera</option>
                  {UAM_FACULTY_MAJORS.map((group) => (
                    <optgroup key={group.faculty} label={group.faculty}>
                      {group.majors.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label
              htmlFor="register-email-input"
              className="block text-sm font-semibold text-[#142E38]"
            >
              Correo institucional
            </label>
            <Input
              id="register-email-input"
              type="email"
              autoComplete="email"
              placeholder="nombre@uamv.edu.ni"
              aria-describedby="register-email-help"
              value={email}
              onChange={(event) => {
                if (normalizeEmailInput(event.target.value) !== normalizeEmailInput(email)) clearPersonal();
                setEmail(event.target.value);
              }}
              disabled={submittingRegister}
              required
            />
            <p id="register-email-help" className="text-xs text-[#566D77]">
              {INVALID_INSTITUTIONAL_EMAIL_MESSAGE}
            </p>
          </div>

          <PasswordStrengthField
            id="register-password-input"
            label="Contraseña"
            value={password}
            onChange={setPassword}
            showStrengthMeter
            disabled={submittingRegister}
          />

          <PasswordStrengthField
            id="register-confirm-password-input"
            label="Confirmar contraseña"
            value={confirmPassword}
            onChange={setConfirmPassword}
            placeholder="Repite tu contraseña"
            disabled={submittingRegister}
          />

          <PrivacyConsentField
            campus
            accepted={consentAccepted}
            onAcceptedChange={setConsentAccepted}
            onPolicyLoaded={setPolicy}
            disabled={submittingRegister}
          />

          <fieldset disabled={submittingRegister} className="grid min-w-0 gap-3 rounded-2xl border border-[#D8E3E6] p-4">
            <legend className="px-1 text-sm font-semibold text-[#142E38]">Información personal opcional</legend>
            {personalOptions?.enabled ? <>
              <p className="text-xs text-[#566D77]">Etnicidad y discapacidad quedan reservadas para ti y la administración autorizada.</p>
              {disclosureFields.map(name => <DisclosureInput key={name} name={name} value={personalValues[name] ?? null}
                purpose={personalOptions.purposes[name]} invalid={invalidDisclosure === name}
                selectClassName="h-11 min-w-0 max-w-full rounded-xl border border-[#D8E3E6] bg-white px-3.5 text-sm text-[#142E38] focus:border-[#0099A8] focus:outline-none focus:ring-2 focus:ring-[#0099A8]/25"
                onChange={value => {
                  setInvalidDisclosure(undefined);
                  setPersonalDraft({ scope, values: { ...personalValues, [name]: value } });
                }} />)}
            </> : <p className="text-xs text-[#566D77]">{deferredPersonalMessage}</p>}
          </fieldset>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button
              type="button"
              variant="outline"
              disabled={submittingRegister}
              onClick={returnToCif}
            >
              Atrás
            </Button>
            <Button
              type="submit"
              size="lg"
              disabled={
                submittingRegister ||
                (policy !== null && !policy.registrationAvailable)
              }
              className="flex-1"
            >
              {submittingRegister
                ? "Creando cuenta y enviando código..."
                : "Crear cuenta y enviar OTP"}
            </Button>
          </div>
        </form>
      ) : null}

      {step === 3 ? (
        <>
        {personalDeferred && <p role="status" className="mb-3 text-sm text-[#566D77]">Parte de la información opcional quedó pendiente. {deferredPersonalMessage}</p>}
        <ParticipantOtpStep
          requestId={verificationRequestId}
          emailHint={email.trim()}
          reviewRegistration
          onRequestIdUpdated={setVerificationRequestId}
          onBackToCredentials={() => setStep(2)}
          onVerified={(result) => {
            if (result.reviewToken) {
              setDirectOutcome(null);
              setReviewToken(result.reviewToken);
            } else {
              setReviewToken(null);
              setDirectOutcome({
                completed: true,
                approvalStatus: result.approvalStatus,
                canApply: result.canApply,
              });
            }
            setStep(4);
          }}
        />
        </>
      ) : null}

      {step === 4 ? (
        <ParticipantReviewStep
          reviewToken={reviewToken}
          directOutcome={directOutcome}
          onRestartRegistration={handleRestart}
          onCompleted={() => session?.clearPendingAuthChallenge()}
        />
      ) : null}
    </AuthSplitShell>
  );
}
