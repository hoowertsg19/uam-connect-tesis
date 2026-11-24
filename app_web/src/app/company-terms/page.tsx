"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, CheckCircle2, FileCheck2, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { AuthSplitShell } from "@/features/auth/components/auth-split-shell";

const COMPANY_TERMS_CLAUSES = [
  {
    title: "1. Veracidad de identidad empresarial y fiscal",
    text: "La empresa garantiza que la razón social, el NIF/RUC, el sector económico y la persona de contacto declarados son auténticos y vigentes.",
  },
  {
    title: "2. Uso exclusivo para empleo y pasantías legítimas",
    text: "Las vacantes publicadas en UAM Connect corresponden únicamente a oportunidades profesionales o prácticas académicas reales, sin cobros ni esquemas engañosos.",
  },
  {
    title: "3. Moderación institucional y aprobación previa",
    text: "Todas las cuentas empresariales inician en estado pendiente de aprobación administrativa UAM. Una vez habilitada, la empresa recibirá instrucciones para su acceso temporal y cambio obligatorio de contraseña.",
  },
  {
    title: "4. Confidencialidad de datos de talento UAM",
    text: "Los currículums, historiales y datos personales de estudiantes y egresados UAM se tratarán estrictamente con fines de reclutamiento y selección.",
  },
] as const;

export default function CompanyTermsPage() {
  const router = useRouter();
  const [accepted, setAccepted] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleContinue = () => {
    if (!accepted) {
      setValidationError(
        "Debes aceptar las condiciones institucionales de UAM Connect For Business para continuar.",
      );
      return;
    }
    router.push("/company-register?termsAccepted=true");
  };

  return (
    <AuthSplitShell
      activeTrack="company"
      badgeLabel="UAM Connect For Business"
      panelTitle="Vincula tu organización con talento universitario preparado"
      panelDescription="Antes de enviar la solicitud de alta empresarial, conoce las normas institucionales que garantizan procesos transparentes y seguros."
      panelHighlights={[
        "Acceso verificado para reclutamiento académico y profesional.",
        "Revisión coordinada por el equipo de empleabilidad UAM.",
        "Control completo de tus vacantes y seguimiento de postulaciones.",
      ]}
      backHref="/company-login"
      backLabel="Volver a acceso empresas"
      formTitle="Términos y condiciones para empresas"
      formDescription="Revisa los compromisos institucionales de colaboración antes de registrar tu organización."
    >
      <div className="space-y-5">
        <div className="space-y-3 rounded-2xl border border-[#D8E3E6] bg-[#FBFDFD] p-4 sm:p-5">
          {COMPANY_TERMS_CLAUSES.map((clause) => (
            <div key={clause.title} className="min-w-0 space-y-1 wrap-break-word">
              <h2 className="flex items-center gap-2 text-sm font-bold text-[#073F4B]">
                <CheckCircle2
                  className="h-4 w-4 shrink-0 text-[#0099A8]"
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1">{clause.title}</span>
              </h2>
              <p className="pl-6 text-xs leading-relaxed text-[#566D77]">
                {clause.text}
              </p>
            </div>
          ))}
        </div>

        <div className="flex items-start gap-3 rounded-2xl border border-[#BCE3E8] bg-[#E7F6F6] p-4 text-xs leading-relaxed text-[#073F4B]">
          <ShieldCheck
            className="mt-0.5 h-4 w-4 shrink-0 text-[#007A87]"
            aria-hidden="true"
          />
          <span className="min-w-0 flex-1 wrap-break-word">
            Tu solicitud permanecerá en estado{" "}
            <strong>Pendiente de aprobación</strong> hasta que el coordinador UAM
            valide tu identidad empresarial.
          </span>
        </div>

        <div className="rounded-2xl border border-[#D8E3E6] bg-white p-4">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={accepted}
              onChange={(event) => {
                setAccepted(event.target.checked);
                if (event.target.checked) setValidationError(null);
              }}
              className="mt-1 h-4 w-4 shrink-0 rounded border-[#566D77] accent-[#0099A8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0099A8]"
            />
            <span className="min-w-0 flex-1 text-sm font-medium text-[#142E38] wrap-break-word">
              Confirmo que he leído y acepto los términos institucionales de UAM
              Connect For Business en representación de mi empresa.
            </span>
          </label>
          {validationError ? (
            <p role="alert" className="mt-2 text-xs font-medium text-[#B33232]">
              {validationError}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            size="lg"
            onClick={handleContinue}
            className="w-full sm:w-auto sm:flex-1"
          >
            <FileCheck2 className="h-4 w-4" aria-hidden="true" />
            Continuar al registro de empresa
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link href="/company-login">
              <Building2 className="h-4 w-4" aria-hidden="true" />
              Ya tenemos cuenta
            </Link>
          </Button>
        </div>
      </div>
    </AuthSplitShell>
  );
}
