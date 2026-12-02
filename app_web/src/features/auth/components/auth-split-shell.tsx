"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, CheckCircle2, ShieldCheck } from "lucide-react";

import { InstitutionalFooter } from "@/components/layout/institutional-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { BrandLogo } from "@/components/shared/brand-logo";
import { cn } from "@/lib/utils";
import { CampusAuthFrame } from "./campus-auth-frame";

export interface AuthSplitStepItem {
  label: string;
  description?: string;
}

interface AuthSplitShellProps {
  activeTrack: "neutral" | "participant" | "company";
  badgeLabel: string;
  panelTitle: string;
  panelDescription: string;
  panelHighlights?: readonly string[];
  formTitle: string;
  formDescription?: string;
  stepIndex?: number;
  steps?: readonly AuthSplitStepItem[];
  backHref?: string;
  backLabel?: string;
  children: ReactNode;
}

export function AuthSplitShell({
  activeTrack,
  badgeLabel,
  panelTitle,
  panelDescription,
  panelHighlights = [],
  formTitle,
  formDescription,
  stepIndex,
  steps,
  backHref = "/role-selection",
  backLabel = "Volver",
  children,
}: AuthSplitShellProps) {
  const isCompany = activeTrack === "company";
  const logoSrc = isCompany
    ? "/assets/logos/logo_for_business.png"
    : "/assets/logos/logo.png";
  const logoAlt = isCompany
    ? "UAM Connect For Business"
    : "UAM Connect Talento";

  const panelGradient = isCompany
    ? "bg-gradient-to-br from-[#0A2530] via-[#073F4B] to-[#007985]"
    : "bg-gradient-to-br from-[#073F4B] via-[#036773] to-[#0099A8]";

  const currentStep = typeof stepIndex === "number" ? stepIndex : undefined;
  const totalSteps = steps?.length ?? 0;
  const activeStepItem =
    currentStep !== undefined && steps ? steps[currentStep - 1] : undefined;

  if (activeTrack === "participant") {
    return (
      <CampusAuthFrame title={panelTitle} description={panelDescription} backHref={backHref} backLabel={backLabel}>
        <section aria-label={formTitle} className="grid gap-5">
          <header key={currentStep ?? formTitle} className="campus-auth__intro campus-enter">
            <h1>{formTitle}</h1>
            {formDescription && <p>{formDescription}</p>}
          </header>
          {currentStep !== undefined && steps && totalSteps > 0 && (
            <div className="campus-auth__steps">
              <p className="text-sm font-semibold text-uam-deep-dark">Paso {Math.min(currentStep, totalSteps)} de {totalSteps}</p>
              <div className="campus-auth__progress" role="progressbar" aria-valuemin={0} aria-valuemax={totalSteps}
                aria-valuenow={Math.min(currentStep, totalSteps)} aria-label="Progreso del proceso">
                <span style={{ transform: `scaleX(${Math.min(currentStep, totalSteps) / totalSteps})` }} />
              </div>
              <ol aria-label="Pasos del proceso">
                {steps.map(({ label, description }, index) => (
                  <li key={label} title={description} aria-current={index + 1 === currentStep ? "step" : undefined}
                    data-done={index + 1 < currentStep ? "" : undefined}>
                    <span aria-hidden="true">{index + 1 < currentStep ? <CheckCircle2 size={14} /> : index + 1}</span>
                    <span>{label}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {children}
          <div className="campus-auth__foot">
            <Link href={backHref}><ArrowLeft size={16} aria-hidden="true" /> {backLabel}</Link>
            <Link href="/privacidad">Aviso de privacidad UAM</Link>
          </div>
        </section>
      </CampusAuthFrame>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col bg-[#F4F7F8] text-[#142E38]">
      <PublicHeader
        activeTrack={activeTrack}
        backHref={backHref}
        backLabel={backLabel}
        showTrackLinks={false}
        showLoginButton={false}
      />

      <main
        id="main-content"
        className="mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-6 sm:px-6 lg:px-8 lg:py-10"
      >
        <div className="grid w-full grid-cols-1 items-stretch gap-6 lg:grid-cols-12 lg:gap-8">
          <aside
            aria-label="Contexto institucional UAM Connect"
            className={cn(
              "relative flex min-w-0 flex-col justify-between overflow-hidden rounded-3xl p-6 text-white shadow-sm sm:p-8 lg:col-span-5",
              panelGradient,
            )}
          >
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center rounded-2xl bg-white/95 px-3.5 py-2 shadow-sm">
                  {isCompany ? (
                    <BrandLogo
                      variant="business"
                      alt={logoAlt}
                      className="w-[108px]"
                    />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={logoSrc}
                      alt={logoAlt}
                      className="h-7 w-auto object-contain"
                    />
                  )}
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold tracking-wide text-white backdrop-blur-xs">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  {badgeLabel}
                </span>
              </div>

              <div className="space-y-3">
                <h2 className="text-2xl font-bold leading-snug tracking-tight text-white sm:text-[1.7rem]">
                  {panelTitle}
                </h2>
                <p className="text-sm leading-relaxed text-[#E7F6F6]">
                  {panelDescription}
                </p>
              </div>

              {steps && totalSteps > 0 ? (
                <ol
                  aria-label="Pasos del proceso"
                  className="hidden space-y-3 pt-2 lg:block"
                >
                  {steps.map((step, idx) => {
                    const stepNumber = idx + 1;
                    const isCompleted =
                      currentStep !== undefined && stepNumber < currentStep;
                    const isActive = currentStep === stepNumber;

                    return (
                      <li
                        key={step.label}
                        className={cn(
                          "flex items-start gap-3 rounded-2xl border px-3.5 py-2.5 transition-colors",
                          isActive
                            ? "border-white/40 bg-white/15"
                            : isCompleted
                              ? "border-white/20 bg-white/10"
                              : "border-white/10 bg-white/5 opacity-80",
                        )}
                      >
                        <span
                          className={cn(
                            "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                            isCompleted
                              ? "bg-[#E7F6F6] text-[#073F4B]"
                              : isActive
                                ? "bg-white text-[#073F4B]"
                                : "border border-white/40 text-white",
                          )}
                        >
                          {isCompleted ? "✓" : stepNumber}
                        </span>
                        <div className="min-w-0 flex-1 wrap-break-word">
                          <p className="text-sm font-semibold text-white">
                            {step.label}
                          </p>
                          {step.description ? (
                            <p className="text-xs leading-relaxed text-[#E7F6F6]/90">
                              {step.description}
                            </p>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              ) : null}

              {panelHighlights.length > 0 ? (
                <ul className="space-y-2.5 pt-1 text-sm text-[#E7F6F6]">
                  {panelHighlights.map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-[#A8ECEF]"
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1 wrap-break-word">{item}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>

            <div className="mt-8 border-t border-white/15 pt-4 text-xs text-[#E7F6F6]/90">
              <span>Universidad Americana · Bolsa de Trabajo Institucional</span>
            </div>
          </aside>

          <section
            aria-label={formTitle}
            className="flex min-w-0 flex-col justify-between rounded-3xl border border-[#D8E3E6] bg-white p-5 shadow-sm sm:p-8 lg:col-span-7"
          >
            <div className="space-y-6">
              {currentStep !== undefined && totalSteps > 0 ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wide text-[#007A87]">
                    <span>
                      Paso {Math.min(currentStep, totalSteps)} de {totalSteps}
                    </span>
                    {activeStepItem ? (
                      <span className="truncate text-[#566D77] normal-case">
                        {activeStepItem.label}
                      </span>
                    ) : null}
                  </div>
                  <div
                    className="h-2 w-full overflow-hidden rounded-full bg-[#E7F6F6]"
                    role="progressbar"
                    aria-valuemin={1}
                    aria-valuemax={totalSteps}
                    aria-valuenow={Math.min(currentStep, totalSteps)}
                    aria-label={`Progreso: paso ${Math.min(currentStep, totalSteps)} de ${totalSteps}`}
                  >
                    <div
                      className="h-full rounded-full bg-[#0099A8] transition-all duration-300"
                      style={{
                        width: `${Math.round((Math.min(currentStep, totalSteps) / totalSteps) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              ) : null}

              <header className="space-y-2">
                <h1 className="text-xl font-bold tracking-tight text-[#073F4B] wrap-break-word sm:text-[1.75rem]">
                  {formTitle}
                </h1>
                {formDescription ? (
                  <p className="text-sm leading-relaxed text-[#566D77]">
                    {formDescription}
                  </p>
                ) : null}
              </header>

              {children}
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#D8E3E6] pt-4 text-xs text-[#566D77]">
              <Link
                href={backHref}
                className="inline-flex min-h-10 items-center gap-1.5 font-semibold text-[#007A87] hover:text-[#073F4B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0099A8]"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                {backLabel}
              </Link>
              <Link
                href="/privacidad"
                className="inline-flex min-h-10 items-center font-medium text-[#566D77] underline decoration-[#D8E3E6] underline-offset-4 hover:text-[#073F4B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0099A8]"
              >
                Aviso de privacidad UAM
              </Link>
            </div>
          </section>
        </div>
      </main>

      <InstitutionalFooter />
    </div>
  );
}
