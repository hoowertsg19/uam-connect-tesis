"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  RefreshCw,
  ShieldX,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  completeRegistrationReview,
  fetchRegistrationReview,
  type CompleteRegistrationReviewResult,
  type RegistrationReviewData,
} from "@/features/auth/api/registration-api";
import {
  GENDER_OPTIONS,
  UAM_FACULTY_MAJORS,
  mapRegistrationApiErrorMessage,
} from "@/features/auth/utils/validation";

interface ParticipantReviewStepProps {
  reviewToken: string | null;
  directOutcome?: CompleteRegistrationReviewResult | null;
  onRestartRegistration: () => void;
  onCompleted?: (result: CompleteRegistrationReviewResult) => void;
}

export function ParticipantReviewStep({
  reviewToken,
  directOutcome = null,
  onRestartRegistration,
  onCompleted,
}: ParticipantReviewStepProps) {
  const [loading, setLoading] = useState(Boolean(reviewToken) && !directOutcome);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reviewData, setReviewData] = useState<RegistrationReviewData | null>(
    null,
  );

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [major, setMajor] = useState("");
  const [gender, setGender] = useState("");
  const [graduationYear, setGraduationYear] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [completedResult, setCompletedResult] =
    useState<CompleteRegistrationReviewResult | null>(directOutcome);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    const activeToken = reviewToken;
    if (!activeToken || directOutcome) {
      return;
    }

    const controller = new AbortController();
    fetchRegistrationReview(activeToken, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setReviewData(data);
        setFirstName(data.firstName);
        setLastName(data.lastName);
        setMajor(data.major);
        setGender(data.gender ?? "");
        setGraduationYear(
          data.graduationYear !== null ? String(data.graduationYear) : "",
        );
        setLoadError(null);
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setLoadError(
          mapRegistrationApiErrorMessage(
            error,
            "Tu enlace temporal de revisión venció o fue invalidado. Inicia sesión para retomarlo de forma segura.",
          ),
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [reviewToken, directOutcome, reloadTick]);

  const handleRetryLoad = () => {
    setLoading(true);
    setLoadError(null);
    setReloadTick((tick) => tick + 1);
  };

  if (!reviewToken && !completedResult) {
    return (
      <div className="space-y-4 rounded-2xl border border-[#D9822B]/35 bg-[#FFF4D9] p-5 text-sm text-[#825500]">
        <div className="flex items-start gap-3">
          <Clock3 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div className="space-y-1">
            <h2 className="font-bold">Sesión de revisión interrumpida</h2>
            <p className="text-xs leading-relaxed">
              Por seguridad, el token temporal de revisión no se conserva tras
              recargar la página. Si ya verificaste tu correo, inicia sesión
              para retomar este paso sin volver a registrarte.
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
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRestartRegistration}
          >
            Reiniciar registro
          </Button>
        </div>
      </div>
    );
  }

  if (completedResult) {
    const isRejected = completedResult.approvalStatus === "REJECTED";
    const isPending = completedResult.approvalStatus === "PENDING";

    if (isRejected) {
      return (
        <div className="space-y-5 rounded-2xl border border-[#B33232]/25 bg-[#FDEEEE] p-6 text-[#142E38]">
          <div className="flex items-start gap-3 text-[#B33232]">
            <ShieldX className="mt-0.5 h-6 w-6 shrink-0" aria-hidden="true" />
            <div className="space-y-1">
              <h2 className="text-lg font-bold">Solicitud no aprobada</h2>
              <p className="text-sm text-[#142E38]">
                Tu cuenta fue marcada como rechazada según los registros
                institucionales vigentes. Contacta al equipo de UAM Connect si
                requieres una aclaración.
              </p>
            </div>
          </div>
          <Link
            href="/role-selection"
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#D8E3E6] bg-white px-5 text-sm font-semibold text-[#073F4B] hover:bg-[#F4F7F8]"
          >
            Volver al inicio
          </Link>
        </div>
      );
    }

    if (isPending) {
      return (
        <div className="space-y-5 rounded-2xl border border-[#D9822B]/35 bg-[#FFF4D9] p-6 text-[#142E38]">
          <div className="flex items-start gap-3 text-[#825500]">
            <Clock3 className="mt-0.5 h-6 w-6 shrink-0" aria-hidden="true" />
            <div className="space-y-1.5">
              <h2 className="text-lg font-bold">
                Cuenta registrada — pendiente de aprobación institucional
              </h2>
              <p className="text-sm leading-relaxed text-[#142E38]">
                Confirmamos tu correo y guardamos tus datos académicos como{" "}
                <strong>egresado UAM</strong>. El equipo de coordinación revisará
                tu solicitud antes de habilitar el ingreso completo a vacantes.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/login"
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#007985] px-5 text-sm font-semibold text-white hover:bg-[#073F4B]"
            >
              Ir al acceso participante
            </Link>
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-5 rounded-2xl border border-[#17694A]/25 bg-[#E9F5EE] p-6 text-[#142E38]">
        <div className="flex items-start gap-3 text-[#17694A]">
          <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0" aria-hidden="true" />
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold">
              ¡Cuenta verificada y aprobada!
            </h2>
            <p className="text-sm leading-relaxed text-[#142E38]">
              Tu perfil estudiantil en UAM Connect ya está activo. Inicia sesión
              con tu correo institucional o CIF para configurar tus competencias y
              explorar oportunidades laborales.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#007985] px-5 text-sm font-semibold text-white hover:bg-[#073F4B]"
          >
            Iniciar sesión ahora
          </Link>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div aria-busy="true" className="py-8 text-sm text-[#566D77]">
        Cargando tu información institucional para revisión final...
      </div>
    );
  }

  if (loadError) {
    return (
      <div
        role="alert"
        className="space-y-4 rounded-2xl border border-[#B33232]/25 bg-[#FDEEEE] p-5 text-sm text-[#B33232]"
      >
        <div className="flex items-start gap-2.5">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{loadError}</span>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button type="button" variant="outline" onClick={handleRetryLoad}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Reintentar
          </Button>
          <Link
            href="/login"
            className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[#007985] px-4 text-xs font-semibold text-white hover:bg-[#073F4B]"
          >
            Ir al login
          </Link>
        </div>
      </div>
    );
  }

  const allCatalogMajors: string[] = UAM_FACULTY_MAJORS.flatMap((group) => [
    ...group.majors,
  ]);
  const hasCustomMajor =
    Boolean(major.trim()) && !allCatalogMajors.includes(major.trim());

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitError(null);

    if (!firstName.trim() || !lastName.trim() || !major.trim()) {
      setSubmitError(
        "Completa tus nombres, apellidos y carrera universitaria para finalizar.",
      );
      return;
    }

    let parsedGradYear: number | undefined;
    if (graduationYear.trim()) {
      const num = Number.parseInt(graduationYear.trim(), 10);
      if (!Number.isInteger(num) || num < 1990 || num > 2040) {
        setSubmitError(
          "Ingresa un año de graduación válido entre 1990 y 2040.",
        );
        return;
      }
      parsedGradYear = num;
    }

    if (!reviewToken) return;
    setSubmitting(true);
    try {
      const result = await completeRegistrationReview(reviewToken, {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        major: major.trim(),
        gender: gender.trim() || undefined,
        graduationYear: parsedGradYear,
      });
      setCompletedResult(result);
      onCompleted?.(result);
    } catch (error) {
      setSubmitError(
        mapRegistrationApiErrorMessage(
          error,
          "No se pudo confirmar la revisión de tus datos. Verifica los campos e intenta de nuevo.",
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {reviewData ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#D8E3E6] bg-[#FBFDFD] px-4 py-3 text-xs text-[#566D77]">
          <span>
            CIF: <strong className="text-[#073F4B]">{reviewData.cif}</strong>
          </span>
          <span>
            Perfil:{" "}
            <strong className="text-[#073F4B]">
              {reviewData.role === "ALUMNI" ? "Egresado UAM" : "Estudiante UAM"}
            </strong>
          </span>
        </div>
      ) : null}

      {submitError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-[#B33232]/25 bg-[#FDEEEE] p-3.5 text-sm text-[#B33232]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{submitError}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor="review-first-name"
            className="block text-sm font-semibold text-[#142E38]"
          >
            Nombres
          </label>
          <Input
            id="review-first-name"
            value={firstName}
            onChange={(event) => setFirstName(event.target.value)}
            required
            disabled={submitting}
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="review-last-name"
            className="block text-sm font-semibold text-[#142E38]"
          >
            Apellidos
          </label>
          <Input
            id="review-last-name"
            value={lastName}
            onChange={(event) => setLastName(event.target.value)}
            required
            disabled={submitting}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="review-major"
          className="block text-sm font-semibold text-[#142E38]"
        >
          Carrera universitaria
        </label>
        <select
          id="review-major"
          value={major}
          onChange={(event) => setMajor(event.target.value)}
          disabled={submitting}
          className="h-11 w-full rounded-xl border border-[#D8E3E6] bg-white px-3.5 text-sm text-[#142E38] focus:border-[#0099A8] focus:outline-none focus:ring-2 focus:ring-[#0099A8]/25"
        >
          <option value="">Selecciona tu carrera</option>
          {hasCustomMajor ? (
            <option value={major}>{major}</option>
          ) : null}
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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor="review-gender"
            className="block text-sm font-semibold text-[#142E38]"
          >
            Género (opcional)
          </label>
          <select
            id="review-gender"
            value={gender}
            onChange={(event) => setGender(event.target.value)}
            disabled={submitting}
            className="h-11 w-full rounded-xl border border-[#D8E3E6] bg-white px-3.5 text-sm text-[#142E38] focus:border-[#0099A8] focus:outline-none focus:ring-2 focus:ring-[#0099A8]/25"
          >
            {GENDER_OPTIONS.map((option) => (
              <option key={option.label} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="review-graduation-year"
            className="block text-sm font-semibold text-[#142E38]"
          >
            Año estimado o de egreso (opcional)
          </label>
          <Input
            id="review-graduation-year"
            inputMode="numeric"
            placeholder="Ej. 2027"
            maxLength={4}
            value={graduationYear}
            onChange={(event) =>
              setGraduationYear(event.target.value.replace(/\D/g, "").slice(0, 4))
            }
            disabled={submitting}
          />
        </div>
      </div>

      <Button type="submit" size="lg" disabled={submitting} className="w-full">
        {submitting ? "Confirmando registro..." : "Confirmar datos y finalizar"}
      </Button>
    </form>
  );
}
