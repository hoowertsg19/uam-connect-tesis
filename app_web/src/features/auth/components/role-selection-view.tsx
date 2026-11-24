import * as React from "react";
import Link from "next/link";
import { ArrowRight, Check, ShieldCheck } from "lucide-react";

import { InstitutionalFooter } from "@/components/layout/institutional-footer";
import { PublicHeader, SkipToMainLink } from "@/components/layout/public-header";
import { BrandLogo } from "@/components/shared/brand-logo";
import { cn } from "@/lib/utils";

interface RoleCardOption {
  id: string;
  number: string;
  href: string;
  title: string;
  subtitle: string;
  bullets: readonly string[];
  ctaLabel: string;
  tone: "participant" | "company";
}

const ROLE_OPTIONS: readonly RoleCardOption[] = [
  {
    id: "participant",
    number: "01",
    href: "/login",
    title: "Soy participante",
    subtitle: "Estudiantes y egresados de la UAM",
    bullets: [
      "Explora vacantes y postúlate",
      "Haz seguimiento a tus oportunidades",
    ],
    ctaLabel: "ENTRAR COMO PARTICIPANTE",
    tone: "participant",
  },
  {
    id: "company",
    number: "02",
    href: "/company-login",
    title: "Soy empresa",
    subtitle: "Organizaciones que buscan talento UAM",
    bullets: [
      "Publica y administra vacantes",
      "Revisa candidaturas y reportes",
    ],
    ctaLabel: "ENTRAR COMO EMPRESA",
    tone: "company",
  },
];

export function RoleSelectionView() {
  return (
    <div className="flex min-h-dvh flex-col bg-[#FBFDFD]">
      <SkipToMainLink />
      {/* Encabezado compacto en móvil y tablet; en escritorio vive en el panel editorial */}
      <PublicHeader
        activeTrack="neutral"
        showTrackLinks={false}
        showLoginButton={false}
        className="lg:hidden"
      />

      <main id="main-content" tabIndex={-1} className="flex flex-1 flex-col wrap-anywhere lg:flex-row">
        {/* Panel editorial izquierdo (Figma V2 83:357) */}
        <aside
          aria-label="Identidad institucional UAM Connect"
          className="uam-editorial-grid relative hidden overflow-hidden border-r border-[#0F5563] text-white lg:flex lg:w-[43%] xl:w-[588px] xl:shrink-0"
        >
          {/* Capas geométricas decorativas del sistema V2 */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-28 -left-24 size-[360px] rounded-full bg-[radial-gradient(circle,rgba(14,216,221,0.18)_0%,rgba(7,63,75,0)_72%)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 bottom-8 size-[420px] rounded-full border border-[#8FE9EC]/12"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 bottom-24 size-[280px] rounded-full border border-[#8FE9EC]/10"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 right-0 h-full w-1 bg-[#2AC6CD]/30"
          />

          <div className="relative z-10 flex w-full flex-col justify-between gap-8 px-8 py-10 xl:px-11 xl:py-11">
            <div className="flex flex-col gap-6">
              <div>
                <div className="inline-flex rounded-[20px] bg-white px-5 py-3 shadow-[0_12px_28px_rgba(3,29,36,0.22)]">
                  <BrandLogo
                    variant="connect"
                    className="w-[180px] xl:w-[204px]"
                    priority
                  />
                </div>
              </div>

              <div className="space-y-4">
                <p className="text-xs font-semibold tracking-[0.14em] text-[#8FE9EC] uppercase">
                  UNIVERSIDAD AMERICANA / NICARAGUA
                </p>
                <h2 className="max-w-[460px] text-[2rem] leading-[1.12] font-bold tracking-[-0.025em] text-white xl:text-[2.625rem]">
                  Talento que conecta con el futuro.
                </h2>
                <div
                  aria-hidden="true"
                  className="h-[5px] w-[116px] rounded-[5px] bg-[#0ED8DD]"
                />
                <p className="max-w-[470px] text-[0.9375rem] leading-[1.6] text-[#C2E1E4]">
                  Un mismo espacio para descubrir oportunidades, desarrollar tu
                  perfil y conectar empresas con talento UAM.
                </p>
              </div>
            </div>

            <div className="space-y-6">
              <div className="overflow-hidden rounded-[24px] border-t-[5px] border-[#0099A8] bg-[#E9F8F7] px-6 py-5 text-[#073F4B] shadow-[0_14px_32px_rgba(3,29,36,0.18)]">
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0 space-y-1.5">
                    <p className="text-[0.6875rem] font-semibold tracking-[0.14em] text-[#007A87] uppercase">
                      IDENTIDAD UAM
                    </p>
                    <p className="text-xl leading-tight font-bold tracking-[-0.02em] text-[#073F4B] xl:text-[1.5rem]">
                      Conecta. Crece. Avanza.
                    </p>
                    <p className="text-xs leading-relaxed text-[#3A5B66] xl:text-[0.8125rem]">
                      Talento universitario, posibilidades reales.
                    </p>
                  </div>
                  <div className="shrink-0">
                    <BrandLogo
                      variant="jaguar"
                      className="w-[62px] xl:w-[76px]"
                      decorative
                    />
                  </div>
                </div>
              </div>

              <p className="text-[0.6875rem] font-medium tracking-[0.04em] text-[#B5D6D7]">
                UAM Connect • Plataforma de oportunidades
              </p>
            </div>
          </div>
        </aside>

        {/* Panel principal de selección de rol */}
        <section
          aria-labelledby="auth01-heading"
          className="flex min-w-0 flex-1 flex-col justify-between bg-[#FBFDFD] px-3.5 py-6 sm:px-8 sm:py-9 lg:px-12 lg:py-11 xl:px-16"
        >
          <div className="mx-auto flex w-full max-w-[660px] flex-1 flex-col justify-center">
            {/* Banda compacta institucional para tablet (768px - 1023px) */}
            <div className="mb-6 hidden items-center justify-between gap-4 rounded-[20px] border border-[#C6E5E6] bg-[#073F4B] px-6 py-4 text-white sm:flex lg:hidden">
              <div className="min-w-0 space-y-1">
                <p className="text-[0.6875rem] font-semibold tracking-[0.12em] text-[#8FE9EC] uppercase">
                  UNIVERSIDAD AMERICANA / NICARAGUA
                </p>
                <p className="text-lg font-bold tracking-[-0.015em] text-white">
                  Talento que conecta con el futuro.
                </p>
              </div>
              <div className="inline-flex size-14 shrink-0 items-center justify-center rounded-xl bg-white p-1.5 shadow-sm">
                <BrandLogo
                  variant="jaguar"
                  className="w-full"
                  decorative
                />
              </div>
            </div>

            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 sm:mb-7">
              <span className="text-[0.6875rem] font-semibold tracking-[0.12em] text-[#007A87] uppercase">
                ACCESO / ELIGE TU ESPACIO
              </span>
              <span className="text-[0.6875rem] font-medium text-[#566D77]">
                UAM Connect / Acceso
              </span>
            </div>

            <header className="mb-6 space-y-2.5 sm:mb-8 sm:space-y-3">
              <h1
                id="auth01-heading"
                className="text-[1.625rem] leading-[1.15] font-bold tracking-[-0.025em] text-[#14343E] sm:text-[2.125rem] xl:text-[2.375rem]"
              >
                ¿Cómo quieres ingresar?
              </h1>
              <p className="max-w-[580px] text-sm leading-[1.6] text-[#566D77] sm:text-[0.9375rem]">
                Elige cómo participar en la comunidad UAM. Cada espacio tiene
                herramientas diseñadas para tus objetivos.
              </p>
            </header>

            <nav aria-label="Selección de espacio de acceso" className="space-y-4">
              {ROLE_OPTIONS.map((option) => {
                const isParticipant = option.tone === "participant";

                return (
                  <Link
                    key={option.id}
                    href={option.href}
                    className={cn(
                      "group relative flex w-full items-center justify-between gap-3 rounded-[22px] border-[1.5px] p-3.5 transition-all duration-[180ms] ease-out sm:gap-5 sm:p-6",
                      "motion-safe:hover:-translate-y-0.5 hover:shadow-[0_14px_30px_rgba(7,63,75,0.08)]",
                      "motion-safe:active:translate-y-0",
                      "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#0099A8] focus-visible:ring-offset-2",
                      isParticipant
                        ? "border-[#9EE0E2] bg-[#EDF9F8] hover:border-[#0099A8] hover:bg-[#E1F5F3]"
                        : "border-[#D8E3E6] bg-white hover:border-[#007985] hover:bg-[#F4F7F8]",
                    )}
                  >
                    {/* Barra vertical de acento lateral del sistema Figma V2 */}
                    <span
                      aria-hidden="true"
                      className={cn(
                        "absolute inset-y-4 left-0 w-[5px] rounded-r-full transition-colors duration-[180ms]",
                        isParticipant
                          ? "bg-[#0099A8] group-hover:bg-[#007985]"
                          : "bg-[#A4CED0] group-hover:bg-[#073F4B]",
                      )}
                    />

                    <div className="min-w-0 flex-1 pl-2 sm:pl-3">
                      <div className="flex flex-wrap items-center justify-between gap-2.5 sm:justify-start sm:gap-3">
                        <div className="flex min-w-0 flex-wrap items-center gap-2.5 sm:gap-3">
                          <span
                            className={cn(
                              "inline-flex h-7 min-w-8 items-center justify-center rounded-full px-2.5 text-xs font-bold tracking-[0.04em]",
                              isParticipant
                                ? "bg-[#D5F0EE] text-[#006A78]"
                                : "bg-[#ECF4F5] text-[#2B4E59]",
                            )}
                          >
                            {option.number}
                          </span>
                          <h2 className="break-words text-base font-bold tracking-[-0.015em] text-[#142E38] sm:text-[1.25rem]">
                            {option.title}
                          </h2>
                        </div>

                        <span
                          aria-hidden="true"
                          className={cn(
                            "inline-flex size-9 shrink-0 items-center justify-center rounded-full text-white sm:hidden",
                            isParticipant ? "bg-[#008A98]" : "bg-[#073F4B]",
                          )}
                        >
                          <ArrowRight className="size-4" />
                        </span>
                      </div>

                      <p className="mt-1.5 text-sm leading-relaxed text-[#425B65]">
                        {option.subtitle}
                      </p>

                      <ul className="mt-3 flex flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:gap-x-5 sm:gap-y-1.5">
                        {option.bullets.map((bullet) => (
                          <li
                            key={bullet}
                            className="flex items-start gap-1.5 text-xs leading-snug text-[#425B65] sm:text-[0.8125rem]"
                          >
                            <Check
                              aria-hidden="true"
                              className={cn(
                                "mt-0.5 size-3.5 shrink-0",
                                isParticipant
                                  ? "text-[#007A87]"
                                  : "text-[#073F4B]",
                              )}
                            />
                            <span className="min-w-0 flex-1 break-words">{bullet}</span>
                          </li>
                        ))}
                      </ul>

                      <p
                        className={cn(
                          "mt-3.5 inline-flex items-center gap-1.5 text-[0.6875rem] font-semibold tracking-[0.08em] uppercase",
                          isParticipant ? "text-[#007A87]" : "text-[#073F4B]",
                        )}
                      >
                        <span>{option.ctaLabel}</span>
                      </p>
                    </div>

                    <span
                      aria-hidden="true"
                      className={cn(
                        "hidden size-[52px] shrink-0 items-center justify-center rounded-full text-white transition-transform duration-[180ms] motion-safe:group-hover:translate-x-0.5 sm:inline-flex",
                        isParticipant
                          ? "bg-[#008A98] group-hover:bg-[#007985]"
                          : "bg-[#073F4B] group-hover:bg-[#0D4E5B]",
                      )}
                    >
                      <ArrowRight className="size-5" />
                    </span>
                  </Link>
                );
              })}
            </nav>

            <div className="mt-7 border-t border-[#DFECEB] pt-4 sm:mt-9 sm:pt-5">
              <div className="flex items-start gap-2.5 text-xs leading-relaxed text-[#566D77]">
                <ShieldCheck
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-[#007A87]"
                />
                <div className="space-y-1">
                  <p>
                    Tus datos y documentos se muestran únicamente con los
                    permisos de tu cuenta.
                  </p>
                  <p className="text-[0.6875rem] text-[#566D77]">
                    Cada pestaña mantiene una sesión web independiente para
                    proteger el acceso institucional.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <InstitutionalFooter className="lg:hidden" />
    </div>
  );
}
