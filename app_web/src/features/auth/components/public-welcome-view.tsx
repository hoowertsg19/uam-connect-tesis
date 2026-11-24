"use client";

import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  BriefcaseBusiness,
  Building2,
  Compass,
  GraduationCap,
  ShieldCheck,
} from "lucide-react";

import { InstitutionalFooter } from "@/components/layout/institutional-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { Button } from "@/components/ui/button";

const WELCOME_STEPS = [
  {
    number: "01",
    title: "Verifica tu identidad UAM",
    description:
      "Estudiantes, egresados y empresas aliadas pasan por validación institucional para mantener una comunidad confiable.",
    icon: ShieldCheck,
  },
  {
    number: "02",
    title: "Configura tu perfil y competencias",
    description:
      "Destaca tus habilidades profesionales o presenta la cultura y sede de tu organización.",
    icon: Compass,
  },
  {
    number: "03",
    title: "Conecta con vacantes verificadas",
    description:
      "Accede a pasantías y puestos profesionales aprobados con seguimiento claro de principio a fin.",
    icon: BriefcaseBusiness,
  },
] as const;

export function PublicWelcomeView() {
  return (
    <div className="flex min-h-dvh flex-col bg-[#FBFDFD] text-[#142E38]">
      <PublicHeader activeTrack="neutral" showTrackLinks showLoginButton />

      <main id="main-content" className="flex-1">
        <section className="border-b border-[#D8E3E6] bg-gradient-to-b from-[#E7F6F6]/70 via-[#FBFDFD] to-[#FBFDFD]">
          <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-10 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:py-16">
            <div className="min-w-0 space-y-6 lg:col-span-7">
              <span className="inline-flex items-center gap-2 rounded-full border border-[#BCE3E8] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#007A87] shadow-xs">
                <BadgeCheck className="h-4 w-4 text-[#0099A8]" aria-hidden="true" />
                Portal oficial de empleabilidad · Universidad Americana
              </span>

              <h1 className="text-2xl font-bold tracking-tight text-[#073F4B] wrap-break-word sm:text-4xl lg:text-[2.75rem] lg:leading-[1.15]">
                Impulsamos el encuentro entre talento UAM y grandes equipos
              </h1>

              <p className="max-w-2xl text-base leading-relaxed text-[#566D77]">
                UAM Connect une a estudiantes y egresados verificados de la
                Universidad Americana con organizaciones comprometidas con el
                crecimiento profesional en Nicaragua y la región.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button asChild size="lg">
                  <Link href="/register">
                    Encontrar oportunidades
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>

                <Button asChild variant="outline" size="lg">
                  <Link href="/role-selection">Ya tengo cuenta</Link>
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-sm">
                <Link
                  href="/company-terms"
                  className="inline-flex items-center gap-1.5 font-semibold text-[#007A87] hover:text-[#073F4B]"
                >
                  <Building2 className="h-4 w-4" aria-hidden="true" />
                  Soy una empresa — Registrar organización
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                <Link
                  href="/company-login"
                  className="font-medium text-[#566D77] underline underline-offset-4 hover:text-[#073F4B]"
                >
                  Acceso empresas
                </Link>
              </div>
            </div>

            <div className="min-w-0 lg:col-span-5">
              <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#073F4B] via-[#036773] to-[#0099A8] p-6 text-white shadow-lg sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex rounded-2xl bg-white/95 px-3 py-1.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/assets/logos/logo.png"
                      alt="UAM Connect"
                      className="h-6 w-auto object-contain"
                    />
                  </div>
                  <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
                    Espíritu Jaguar UAM
                  </span>
                </div>

                <div className="mt-6 rounded-2xl border border-white/20 bg-white/95 p-5 text-[#142E38] shadow-md">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E7F6F6] px-2.5 py-1 font-semibold text-[#007A87]">
                      <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
                      Ejemplo ilustrativo
                    </span>
                    <span className="font-semibold text-[#17694A]">
                      Empresa verificada
                    </span>
                  </div>
                  <h2 className="mt-3 text-base font-bold text-[#073F4B]">
                    Pasantías y vacantes profesionales verificadas
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#566D77]">
                    Oportunidades revisadas por coordinación académica UAM para
                    impulsar tu primera experiencia o siguiente paso laboral.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold text-[#073F4B]">
                    <span className="rounded-lg bg-[#F4F7F8] px-2.5 py-1">
                      Validación CIF
                    </span>
                    <span className="rounded-lg bg-[#F4F7F8] px-2.5 py-1">
                      Empresas aliadas
                    </span>
                    <span className="rounded-lg bg-[#F4F7F8] px-2.5 py-1">
                      Seguimiento claro
                    </span>
                  </div>
                </div>

                <p className="mt-5 text-xs text-[#E7F6F6]">
                  Talento que conecta con el futuro · Managua, Nicaragua
                </p>
              </div>
            </div>
          </div>
        </section>

        <section
          aria-labelledby="welcome-steps-heading"
          className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 lg:px-8"
        >
          <div className="max-w-2xl space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[#007A87]">
              ¿Cómo funciona?
            </span>
            <h2
              id="welcome-steps-heading"
              className="text-2xl font-bold tracking-tight text-[#073F4B]"
            >
              Tres pasos simples para comenzar en UAM Connect
            </h2>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
            {WELCOME_STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <article
                  key={step.number}
                  className="flex flex-col justify-between rounded-3xl border border-[#D8E3E6] bg-white p-6 shadow-xs"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-2xl font-extrabold text-[#0099A8]">
                        {step.number}
                      </span>
                      <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#E7F6F6] text-[#007A87]">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                    </div>
                    <h3 className="mt-4 text-base font-bold text-[#073F4B]">
                      {step.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#566D77]">
                      {step.description}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <section className="mx-auto w-full max-w-6xl px-4 pb-12 sm:px-6 lg:px-8">
          <div className="flex flex-col items-start justify-between gap-6 rounded-3xl border border-[#BCE3E8] bg-[#E7F6F6]/70 p-6 sm:flex-row sm:items-center sm:p-8">
            <div className="flex w-full min-w-0 flex-wrap items-center gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/assets/logos/uamletras.png"
                alt="Universidad Americana UAM"
                className="h-10 max-w-full w-auto shrink-0 object-contain"
              />
              <div className="min-w-0 max-w-full flex-1 basis-full wrap-break-word sm:basis-auto">
                <h2 className="text-lg font-bold text-[#073F4B]">
                  ¿Listo para ingresar o registrar tu cuenta?
                </h2>
                <p className="text-sm text-[#566D77]">
                  Elige el acceso de estudiante o egresado, o el portal para
                  empresas aliadas.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <Button asChild>
                <Link href="/role-selection">Ir a selección de rol</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/privacidad">Aviso de privacidad</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      <InstitutionalFooter />
    </div>
  );
}
