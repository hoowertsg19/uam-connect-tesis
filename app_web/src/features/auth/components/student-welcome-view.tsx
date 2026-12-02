"use client";

import Link from "next/link";
import { ArrowRight, Compass, Sparkles, Target } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useSession } from "@/features/auth/context/session-provider";
import { CampusAuthFrame } from "./campus-auth-frame";

export function StudentWelcomeView() {
  const { user, signOut } = useSession();
  const displayName = user?.firstName?.trim() || "Talento UAM";

  return (
    <CampusAuthFrame title="Tu recorrido profesional" description="Prepara tu perfil para descubrir empleos y pasantías en UAM Connect."
      backHref="/student-dashboard" backLabel="Ir a mi espacio">
        <section className="grid gap-5">
          <header className="campus-auth__intro">
            <h1>
              ¡Bienvenido, {displayName}! Personaliza tu recorrido profesional
            </h1>
            <p>
              Configura tus competencias clave y modalidades preferidas para
              priorizar vacantes y pasantías afines a tu carrera universitaria.
            </p>
          </header>

          <div className="space-y-6">
            <div className="grid divide-y divide-border">
              <article className="py-3">
                <Target className="h-5 w-5 text-[#0099A8]" aria-hidden="true" />
                <h2 className="mt-3 text-sm font-bold text-[#073F4B]">
                  1. Elige tus competencias
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#566D77]">
                  Selecciona al menos 3 habilidades técnicas o transversales y
                  agrega competencias personalizadas.
                </p>
              </article>

              <article className="py-3">
                <Compass className="h-5 w-5 text-[#0099A8]" aria-hidden="true" />
                <h2 className="mt-3 text-sm font-bold text-[#073F4B]">
                  2. Define áreas y modalidad
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#566D77]">
                  Indica si buscas modalidad presencial, híbrida o remota según
                  tu disponibilidad académica.
                </p>
              </article>

              <article className="py-3">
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
    </CampusAuthFrame>
  );
}
