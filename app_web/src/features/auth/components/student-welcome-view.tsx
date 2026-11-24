"use client";

import Link from "next/link";
import { ArrowRight, Compass, Sparkles, Target } from "lucide-react";

import { InstitutionalFooter } from "@/components/layout/institutional-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { Button } from "@/components/ui/button";
import { useSession } from "@/features/auth/context/session-provider";

export function StudentWelcomeView() {
  const { user, signOut } = useSession();
  const displayName = user?.firstName?.trim() || "Talento UAM";

  return (
    <div className="flex min-h-dvh flex-col bg-[#F4F7F8] text-[#142E38]">
      <PublicHeader
        activeTrack="participant"
        backHref="/student-dashboard"
        backLabel="Ir a mi espacio"
        showTrackLinks={false}
        showLoginButton={false}
      />

      <main
        id="main-content"
        className="mx-auto flex w-full max-w-5xl flex-1 items-center px-4 py-8 sm:px-6 lg:px-8"
      >
        <section className="w-full overflow-hidden rounded-3xl border border-[#D8E3E6] bg-white shadow-sm">
          <div className="bg-gradient-to-br from-[#073F4B] via-[#036773] to-[#0099A8] px-6 py-8 text-white sm:px-10 sm:py-10">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Bienvenida a UAM Connect · Talento UAM
            </div>
            <h1 className="mt-4 text-xl font-bold tracking-tight wrap-break-word sm:text-3xl">
              ¡Bienvenido, {displayName}! Personaliza tu recorrido profesional
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#E7F6F6]">
              Configura tus competencias clave y modalidades preferidas para
              priorizar vacantes y pasantías afines a tu carrera universitaria.
            </p>
          </div>

          <div className="space-y-6 p-6 sm:p-10">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <article className="rounded-2xl border border-[#D8E3E6] bg-[#FBFDFD] p-5">
                <Target className="h-5 w-5 text-[#0099A8]" aria-hidden="true" />
                <h2 className="mt-3 text-sm font-bold text-[#073F4B]">
                  1. Elige tus competencias
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#566D77]">
                  Selecciona al menos 3 habilidades técnicas o transversales y
                  agrega competencias personalizadas.
                </p>
              </article>

              <article className="rounded-2xl border border-[#D8E3E6] bg-[#FBFDFD] p-5">
                <Compass className="h-5 w-5 text-[#0099A8]" aria-hidden="true" />
                <h2 className="mt-3 text-sm font-bold text-[#073F4B]">
                  2. Define áreas y modalidad
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#566D77]">
                  Indica si buscas modalidad presencial, híbrida o remota según
                  tu disponibilidad académica.
                </p>
              </article>

              <article className="rounded-2xl border border-[#D8E3E6] bg-[#FBFDFD] p-5">
                <Sparkles className="h-5 w-5 text-[#0099A8]" aria-hidden="true" />
                <h2 className="mt-3 text-sm font-bold text-[#073F4B]">
                  3. Descubre oportunidades reales
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#566D77]">
                  Guarda tus preferencias en el servidor y accede a tu espacio
                  autenticado de participante.
                </p>
              </article>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#D8E3E6] pt-6">
              <div className="flex flex-wrap gap-3">
                <Button asChild size="lg">
                  <Link href="/student-skills">
                    Personalizar mis competencias
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
                <Button asChild variant="outline" size="lg">
                  <Link href="/student-dashboard">Ir directo a mi espacio</Link>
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
