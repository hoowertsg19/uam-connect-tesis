"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  ShieldX,
} from "lucide-react";

import { SectorCatalogStatus, useCompanySectors } from "@/features/company/sector-catalog";
import { Button } from "@/components/ui/button";
import { AcademicLevelField, CorporatePhoneFields, RecruiterJobTitleField, isCompanyPhone, isPhoneExtension, isRecruiterJobTitle } from "@/features/company/contact-fields";
import { Input } from "@/components/ui/input";
import {
  registerCompany,
  type CompanyRegisterResult,
} from "@/features/auth/api/registration-api";
import {
  AuthSplitShell,
  type AuthSplitStepItem,
} from "@/features/auth/components/auth-split-shell";
import { PrivacyConsentField } from "@/features/auth/components/privacy-consent-field";
import { SharedReviewNotice, useAcademicPilotNotice } from "@/features/auth/components/shared-review-notice";
import { useOptionalSession } from "@/features/auth/context/session-provider";
import {
  CENTRAL_AMERICA_DIAL_CODES,
  NICARAGUA_DEPARTMENTS,
  NIF_REGEX,
  isValidGeneralEmail,
  mapRegistrationApiErrorMessage,
} from "@/features/auth/utils/validation";
import type { PublicPrivacyPolicy } from "@/types/api";

type CompanyStep = 1 | 2 | 3;

const COMPANY_REGISTER_STEPS: readonly AuthSplitStepItem[] = [
  {
    label: "Identidad empresarial",
    description: "Razón social, NIF fiscal, sector y descripción breve.",
  },
  {
    label: "Contacto, ubicación y aviso legal",
    description: "Responsable, sede y consentimiento institucional.",
  },
  {
    label: "Estado de solicitud",
    description: "Confirmación del envío y revisión administrativa UAM.",
  },
];

interface CompanyRegisterViewProps {
  termsPreaccepted?: boolean;
}

export function CompanyRegisterView({
  termsPreaccepted = false,
}: CompanyRegisterViewProps) {
  const [step, setStep] = useState<CompanyStep>(1);

  // Paso 1: Datos empresariales
  const [companyName, setCompanyName] = useState("");
  const [nif, setNif] = useState("");
  const catalog = useCompanySectors();
  const [sector, setSector] = useState("");
  const [description, setDescription] = useState("");

  // Paso 2: Contacto, ubicación y consentimiento
  const [contactName, setContactName] = useState("");
  const [email, setEmail] = useState("");
  const [dialCode, setDialCode] = useState<string>(
    CENTRAL_AMERICA_DIAL_CODES[0].code,
  );
  const [phoneDigits, setPhoneDigits] = useState("");
  const [recruiterJobTitle, setRecruiterJobTitle] = useState("");
  const [recruiterAcademicLevel, setRecruiterAcademicLevel] = useState("");
  const [corporatePhone, setCorporatePhone] = useState("");
  const [phoneExtension, setPhoneExtension] = useState("");
  const [location, setLocation] = useState<string>(NICARAGUA_DEPARTMENTS[0]);
  const [officeAddress, setOfficeAddress] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(termsPreaccepted);
  const [policy, setPolicy] = useState<PublicPrivacyPolicy | null>(null);
  const [consentAccepted, setConsentAccepted] = useState(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<CompanyRegisterResult | null>(null);
  const session = useOptionalSession();
  const sharedSession = Boolean(session?.user?.sharedReviewAccount);
  const academicPilot = useAcademicPilotNotice(sharedSession || policy?.status === "academic-pilot");
  const showSharedNotice = sharedSession || policy?.status === "academic-pilot" || academicPilot;

  const handleStep1Continue = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);

    const normalizedNif = nif.trim().toUpperCase();
    setNif(normalizedNif);

    if (companyName.trim().length < 2) {
      setErrorMessage("Ingresa el nombre oficial o razón social de la empresa.");
      return;
    }

    if (!NIF_REGEX.test(normalizedNif)) {
      setErrorMessage(
        "Ingresa un RUC nicaragüense de 14 caracteres o un NIF con el formato ABC1234567-X.",
      );
      return;
    }

    if (!catalog.ready || !sector) {
      setErrorMessage("Selecciona el sector económico de tu empresa.");
      return;
    }

    if (description.trim().length < 20) {
      setErrorMessage(
        "Describe brevemente a tu organización (mínimo 20 caracteres).",
      );
      return;
    }

    setStep(2);
  };

  const handleStep2Submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);

    if (contactName.trim().length < 2) {
      setErrorMessage("Ingresa el nombre de la persona de contacto.");
      return;
    }

    if (!isValidGeneralEmail(email)) {
      setErrorMessage("Ingresa un correo electrónico corporativo válido.");
      return;
    }

    const cleanDigits = phoneDigits.replace(/\D/g, "");
    if (cleanDigits.length !== 8) {
      setErrorMessage(
        "El número telefónico de contacto debe contener exactamente 8 dígitos.",
      );
      return;
    }

    if (!recruiterAcademicLevel) {
      setErrorMessage("Selecciona el nivel académico del reclutador.");
      return;
    }
    if (!isRecruiterJobTitle(recruiterJobTitle)) {
      setErrorMessage("Ingresa un cargo del reclutador de 2 a 100 caracteres.");
      const field = event.currentTarget.elements.namedItem("company-recruiter-title");
      if (field instanceof HTMLInputElement) field.focus();
      return;
    }
    if (!isCompanyPhone(corporatePhone)) {
      setErrorMessage("Ingresa un teléfono corporativo válido de 7 a 15 dígitos.");
      return;
    }
    if (!isPhoneExtension(phoneExtension)) {
      setErrorMessage("La extensión debe contener de 1 a 10 dígitos.");
      return;
    }
    if (!location.trim() || officeAddress.trim().length < 6) {
      setErrorMessage(
        "Indica el departamento y la dirección exacta de oficina.",
      );
      return;
    }

    if (!termsAccepted) {
      setErrorMessage(
        "Debes aceptar los términos institucionales de UAM Connect For Business.",
      );
      return;
    }

    if (!policy || !policy.registrationAvailable || !policy.version) {
      setErrorMessage(
        "El registro requiere que el aviso de privacidad institucional esté vigente y disponible.",
      );
      return;
    }

    if (!consentAccepted) {
      setErrorMessage(
        "Debes aceptar el aviso de privacidad institucional para enviar la solicitud.",
      );
      return;
    }

    setSubmitting(true);
    try {
      const response = await registerCompany({
        companyName,
        email,
        nif,
        sector,
        phone: `${dialCode} ${cleanDigits}`,
        recruiterAcademicLevel,
        recruiterJobTitle,
        corporatePhone: corporatePhone.trim(),
        phoneExtension: phoneExtension.trim() || null,
        location,
        officeAddress,
        description,
        contactName,
        consentAccepted: true,
        consentVersion: policy.version,
      });
      setResult(response);
      setStep(3);
    } catch (error) {
      setErrorMessage(
        mapRegistrationApiErrorMessage(
          error,
          "No fue posible registrar la solicitud empresarial. Verifica los datos e intenta nuevamente.",
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const stepTitles: Record<CompanyStep, { title: string; description: string }> =
    {
      1: {
        title: "Solicitud de registro empresarial",
        description:
          "Completa los datos fiscales y de perfil de tu organización para solicitar acceso a UAM Connect For Business.",
      },
      2: {
        title: "Contacto, sede y autorizaciones",
        description:
          "Indica quién administrará las vacantes y confirma el aviso de privacidad institucional.",
      },
      3: {
        title: "Estado de la solicitud empresarial",
        description:
          "Revisa el estado asignado por el sistema y los próximos pasos.",
      },
    };

  return (
    <AuthSplitShell
      activeTrack="company"
      badgeLabel="Registro For Business"
      panelTitle="Incorpora tu empresa a la red laboral de la UAM"
      panelDescription="Publica vacantes y pasantías verificadas para estudiantes y egresados de la Universidad Americana con acompañamiento institucional."
      stepIndex={step}
      steps={COMPANY_REGISTER_STEPS}
      backHref="/company-login"
      backLabel="Volver a acceso empresas"
      formTitle={stepTitles[step].title}
      formDescription={stepTitles[step].description}
    >
      <SharedReviewNotice
        visible={showSharedNotice && (step === 1 || step === 2)}
        className="mb-4"
      />
      {errorMessage && step !== 3 ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-[#B33232]/25 bg-[#FDEEEE] p-3.5 text-sm text-[#B33232]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      {step === 1 ? (
        <form onSubmit={handleStep1Continue} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="company-name-input"
              className="block text-sm font-semibold text-[#142E38]"
            >
              Nombre de la empresa / Razón social
            </label>
            <Input
              id="company-name-input"
              placeholder="Ej. Innovación Tecnológica S.A."
              value={companyName}
              onChange={(event) => setCompanyName(event.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="company-nif-input"
                className="block text-sm font-semibold text-[#142E38]"
              >
                NIF / RUC
              </label>
              <Input
                id="company-nif-input"
                placeholder="Ej. J seguido de 13 dígitos"
                maxLength={14}
                value={nif}
                onChange={(event) => setNif(event.target.value.toUpperCase())}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="company-sector-select"
                className="block text-sm font-semibold text-[#142E38]"
              >
                Sector económico
              </label>
              <select
                id="company-sector-select"
                value={sector}
                disabled={!catalog.ready}
                required
                onChange={(event) => setSector(event.target.value)}
                className="h-11 w-full rounded-xl border border-[#D8E3E6] bg-white px-3.5 text-sm text-[#142E38] focus:border-[#0099A8] focus:outline-none focus:ring-2 focus:ring-[#0099A8]/25"
              >
                <option value="">Selecciona un sector</option>
                {catalog.options().map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
              <SectorCatalogStatus catalog={catalog} />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="company-description-input"
              className="block text-sm font-semibold text-[#142E38]"
            >
              Descripción de la empresa (mínimo 20 caracteres)
            </label>
            <textarea
              id="company-description-input"
              rows={3}
              placeholder="Describe brevemente la actividad principal, cultura de trabajo y áreas en las que contratan talento UAM."
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              className="w-full rounded-xl border border-[#D8E3E6] bg-white p-3.5 text-sm text-[#142E38] placeholder:text-[#566D77] focus:border-[#0099A8] focus:outline-none focus:ring-2 focus:ring-[#0099A8]/25"
              required
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <Link
              href="/company-terms"
              className="text-xs font-semibold text-[#007A87] underline underline-offset-4 hover:text-[#073F4B]"
            >
              Consultar términos para empresas
            </Link>
            <Button type="submit" size="lg">
              Continuar a contacto y sede
            </Button>
          </div>
        </form>
      ) : null}

      {step === 2 ? (
        <form onSubmit={handleStep2Submit} noValidate className="space-y-4">
          <fieldset className="min-w-0 space-y-4">
            <legend className="mb-2 font-bold text-[#073F4B]">Información del reclutador</legend>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="company-contact-name"
                className="block text-sm font-semibold text-[#142E38]"
              >
                Nombre del contacto responsable
              </label>
              <Input
                id="company-contact-name"
                placeholder="Ej. María Fernanda Solís"
                value={contactName}
                onChange={(event) => setContactName(event.target.value)}
                disabled={submitting}
                required
              />
            </div>

            <AcademicLevelField id="company-academic-level" value={recruiterAcademicLevel}
              onChange={setRecruiterAcademicLevel} disabled={submitting} required />
            <RecruiterJobTitleField id="company-recruiter-title" value={recruiterJobTitle}
              onChange={setRecruiterJobTitle} disabled={submitting} required />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="company-phone-digits"
                className="block text-sm font-semibold text-[#142E38]"
              >
                Teléfono personal del reclutador (8 dígitos)
              </label>
              <div className="flex gap-2">
                <select
                  aria-label="Código de país"
                  value={dialCode}
                  onChange={(event) => setDialCode(event.target.value)}
                  disabled={submitting}
                  className="h-11 rounded-xl border border-[#D8E3E6] bg-white px-2.5 text-xs font-semibold text-[#142E38] focus:border-[#0099A8] focus:outline-none focus:ring-2 focus:ring-[#0099A8]/25"
                >
                  {CENTRAL_AMERICA_DIAL_CODES.map((item) => (
                    <option key={item.code} value={item.code}>
                      {item.label}
                    </option>
                  ))}
                </select>
                <Input
                  id="company-phone-digits"
                  type="tel"
                  inputMode="numeric"
                  placeholder="88887777"
                  maxLength={8}
                  value={phoneDigits}
                  onChange={(event) =>
                    setPhoneDigits(event.target.value.replace(/\D/g, "").slice(0, 8))
                  }
                  disabled={submitting}
                  className="flex-1"
                  required
                />
              </div>
            </div>

          </div>
          </fieldset>

          <fieldset className="min-w-0 space-y-4">
            <legend className="mb-2 font-bold text-[#073F4B]">Información de la empresa</legend>
            <div className="grid gap-1.5">
              <label htmlFor="company-email-input" className="text-sm font-semibold text-[#142E38]">Correo corporativo</label>
              <Input id="company-email-input" type="email" value={email}
                onChange={event => setEmail(event.target.value)} disabled={submitting} required />
            </div>
            <CorporatePhoneFields id="company-corporate-phone" phone={corporatePhone} extension={phoneExtension}
              onPhoneChange={setCorporatePhone} onExtensionChange={setPhoneExtension} disabled={submitting} required />
            <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="company-location-select"
                className="block text-sm font-semibold text-[#142E38]"
              >
                Departamento
              </label>
              <select
                id="company-location-select"
                value={location}
                onChange={(event) => setLocation(event.target.value)}
                disabled={submitting}
                className="h-11 w-full rounded-xl border border-[#D8E3E6] bg-white px-3.5 text-sm text-[#142E38] focus:border-[#0099A8] focus:outline-none focus:ring-2 focus:ring-[#0099A8]/25"
              >
                {NICARAGUA_DEPARTMENTS.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="company-office-address"
              className="block text-sm font-semibold text-[#142E38]"
            >
              Dirección exacta de oficina
            </label>
            <Input
              id="company-office-address"
              placeholder="Ej. Km 5 Carretera a Masaya, Centro Corporativo"
              value={officeAddress}
              onChange={(event) => setOfficeAddress(event.target.value)}
              disabled={submitting}
              required
            />
          </div>

          </fieldset>

          <div className="rounded-2xl border border-[#D8E3E6] bg-[#FBFDFD] p-4">
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={termsAccepted}
                disabled={submitting}
                onChange={(event) => setTermsAccepted(event.target.checked)}
                className="mt-1 h-4 w-4 shrink-0 rounded border-[#566D77] accent-[#0099A8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0099A8]"
              />
              <span className="text-xs leading-relaxed text-[#142E38]">
                Acepto los{" "}
                <Link
                  href="/company-terms"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#007A87] underline underline-offset-4"
                >
                  términos y condiciones para empresas
                </Link>{" "}
                de UAM Connect For Business.
              </span>
            </label>
          </div>

          <PrivacyConsentField
            accepted={consentAccepted}
            onAcceptedChange={setConsentAccepted}
            onPolicyLoaded={setPolicy}
            disabled={submitting}
          />

          <div className="flex flex-wrap gap-3 pt-1">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => {
                setErrorMessage(null);
                setStep(1);
              }}
            >
              Atrás
            </Button>
            <Button
              type="submit"
              size="lg"
              disabled={
                submitting ||
                (policy !== null && !policy.registrationAvailable)
              }
              className="flex-1"
            >
              {submitting
                ? "Enviando solicitud..."
                : "Enviar solicitud de empresa"}
            </Button>
          </div>
        </form>
      ) : null}

      {step === 3 && result ? (
        result.approvalStatus === "REJECTED" ? (
          <div className="space-y-4 rounded-2xl border border-[#B33232]/25 bg-[#FDEEEE] p-6">
            <div className="flex items-start gap-3 text-[#B33232]">
              <ShieldX className="mt-0.5 h-6 w-6 shrink-0" aria-hidden="true" />
              <div className="space-y-1">
                <h2 className="text-lg font-bold">Solicitud rechazada</h2>
                <p className="text-sm text-[#142E38]">
                  La cuenta empresarial de {result.companyName} no pudo ser
                  aprobada en este momento. Comunícate con coordinación UAM para
                  revisar los motivos.
                </p>
              </div>
            </div>
            <Button asChild variant="outline">
              <Link href="/role-selection">Volver al inicio</Link>
            </Button>
          </div>
        ) : result.approvalStatus === "APPROVED" ? (
          <div className="space-y-4 rounded-2xl border border-[#17694A]/25 bg-[#E9F5EE] p-6">
            <div className="flex items-start gap-3 text-[#17694A]">
              <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0" aria-hidden="true" />
              <div className="space-y-1">
                <h2 className="text-lg font-bold">
                  ¡Empresa aprobada en UAM Connect!
                </h2>
                <p className="text-sm text-[#142E38]">
                  La organización <strong>{result.companyName}</strong> está
                  aprobada. Ingresa al portal empresarial con tus credenciales
                  asignadas.
                </p>
              </div>
            </div>
            <Button asChild size="lg">
              <Link href="/company-login">Ir al acceso para empresas</Link>
            </Button>
          </div>
        ) : (
          <div className="space-y-5 rounded-2xl border border-[#D9822B]/35 bg-[#FFF4D9] p-6">
            <div className="flex items-start gap-3 text-[#825500]">
              <Clock3 className="mt-0.5 h-6 w-6 shrink-0" aria-hidden="true" />
              <div className="space-y-1.5">
                <span className="inline-flex rounded-full bg-white/80 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-[#825500]">
                  Estado: Pendiente de aprobación
                </span>
                <h2 className="text-lg font-bold text-[#142E38]">
                  Solicitud de {result.companyName} registrada correctamente
                </h2>
                <p className="text-sm leading-relaxed text-[#142E38]">
                  Tu cuenta se creó en revisión administrativa y aún no tiene
                  acceso habilitado al panel de empresa. Cuando el administrador
                  UAM apruebe la solicitud, recibirás una contraseña temporal al
                  correo <strong>{result.email}</strong> para ingresar y
                  actualizar tu contraseña definitiva.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link href="/company-login">Volver al acceso empresas</Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link href="/welcome">Conocer UAM Connect</Link>
              </Button>
            </div>
          </div>
        )
      ) : null}
    </AuthSplitShell>
  );
}
