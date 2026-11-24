"use client";

import Link from "next/link";
import { ArrowRight, BriefcaseBusiness, Building2, Users } from "lucide-react";

import { InstitutionalFooter } from "@/components/layout/institutional-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { BrandLogo } from "@/components/shared/brand-logo";
import { Button } from "@/components/ui/button";
import { useSession } from "@/features/auth/context/session-provider";

export function CompanyWelcomeView() {
  const { user, signOut } = useSession();

  return (
    <div className="flex min-h-dvh flex-col bg-[#F4F7F8] text-[#142E38]">
      <PublicHeader
        activeTrack="company"
        backHref="/company-dashboard"
        backLabel="Ir al panel de empresa"
        showTrackLinks={false}
        showLoginButton={false}
      />

      <main
        id="main-content"
        className="mx-auto flex w-full max-w-5xl flex-1 items-center px-4 py-8 sm:px-6 lg:px-8"
      >
        <section className="w-full overflow-hidden rounded-3xl border border-[#D8E3E6] bg-white shadow-sm">
          <div className="bg-gradient-to-br from-[#0A2530] via-[#073F4B] to-[#007985] px-6 py-8 text-white sm:px-10 sm:py-10">
            <div className="inline-flex items-center rounded-2xl bg-white/95 px-3.5 py-2 shadow-sm">
              <BrandLogo
                variant="business"
                alt="UAM Connect For Business"
                className="w-[108px]"
              />
            </div>
            <h1 className="mt-4 text-xl font-bold tracking-tight wrap-break-word sm:text-3xl">
              ¡Bienvenida a UAM Connect For Business!
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#E7F6F6]">
              Sesión empresarial verificada para{" "}
              <strong>{user?.email ?? "tu organización"}</strong>. Completa la
              presentación pública de tu empresa antes de publicar oportunidades.
            </p>
          </div>

          <div className="space-y-6 p-6 sm:p-10">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <article className="rounded-2xl border border-[#D8E3E6] bg-[#FBFDFD] p-5">
                <Building2 className="h-5 w-5 text-[#007985]" aria-hidden="true" />
                <h2 className="mt-3 text-sm font-bold text-[#073F4B]">
                  1. Identidad organizacional
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#566D77]">
                  Verifica tu sector, descripción corporativa, teléfono y sede
                  para generar confianza en los candidatos.
                </p>
              </article>

              <article className="rounded-2xl border border-[#D8E3E6] bg-[#FBFDFD] p-5">
                <BriefcaseBusiness
                  className="h-5 w-5 text-[#007985]"
                  aria-hidden="true"
                />
                <h2 className="mt-3 text-sm font-bold text-[#073F4B]">
                  2. Vacantes y pasantías
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#566D77]">
                  Publica convocatorias dirigidas al talento de las distintas
                  facultades UAM con revisión coordinada.
                </p>
              </article>

              <article className="rounded-2xl border border-[#D8E3E6] bg-[#FBFDFD] p-5">
                <Users className="h-5 w-5 text-[#007985]" aria-hidden="true" />
                <h2 className="mt-3 text-sm font-bold text-[#073F4B]">
                  3. Selección transparente
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#566D77]">
                  Da seguimiento ordenado a cada postulación desde tu panel
                  empresarial.
                </p>
              </article>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#D8E3E6] pt-6">
              <div className="flex flex-wrap gap-3">
                <Button asChild size="lg">
                  <Link href="/company-onboarding">
                    Completar perfil empresarial
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
                <Button asChild variant="outline" size="lg">
                  <Link href="/company-dashboard">Ir directo al panel</Link>
                </Button>
              </div>

              <button
                type="button"
                onClick={() => void signOut("logged_out")}
                className="text-xs font-semibold text-[#566D77] underline underline-offset-4 hover:text-[#073F4B]"
              >
                Cerrar sesión
              </button>
            </div>
          </div>
        </section>
      </main>

      <InstitutionalFooter />
    </div>
  );
}
