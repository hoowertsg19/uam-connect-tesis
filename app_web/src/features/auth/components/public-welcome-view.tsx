import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Building2 } from "lucide-react";

import { InstitutionalFooter } from "@/components/layout/institutional-footer";
import { PublicHeader, SkipToMainLink } from "@/components/layout/public-header";
import { Button } from "@/components/ui/button";

const steps = [
  ["Identificación institucional", "Identifícate con tu CIF para continuar con el registro."],
  ["Perfil profesional", "Organiza tu experiencia, habilidades y CV para postular."],
  ["Vacantes y seguimiento", "Encuentra empleos y pasantías y revisa el estado de tus postulaciones."],
];

export function PublicWelcomeView() {
  return (
    <div className="campus-public">
      <SkipToMainLink />
      <PublicHeader activeTrack="neutral" showTrackLinks showLoginButton />
      <main id="main-content" tabIndex={-1} className="campus-landing">
        <section className="campus-landing__hero" aria-labelledby="campus-welcome">
          <div className="campus-landing__copy campus-enter">
            <h1 id="campus-welcome">Empleo y pasantías para la comunidad UAM.</h1>
            <p>La bolsa de trabajo de la Universidad Americana conecta a estudiantes y egresados con oportunidades en Nicaragua.</p>
            <div className="campus-landing__actions">
              <Button asChild size="lg"><Link href="/register">Encontrar oportunidades <ArrowRight size={18} aria-hidden="true" /></Link></Button>
              <Button asChild variant="outline" size="lg"><Link href="/role-selection">Ya tengo cuenta</Link></Button>
            </div>
          </div>
          <div className="campus-landing__art">
            <Image src="/assets/participant/campus-uam.webp" width={1200} height={1031}
              alt="Ilustración de la entrada del edificio A de la Universidad Americana"
              sizes="(min-width: 1600px) 650px, (min-width: 768px) 44vw, 92vw" fetchPriority="high" loading="eager" />
          </div>
        </section>
        <section className="campus-landing__steps" aria-labelledby="campus-welcome-steps">
          <h2 id="campus-welcome-steps">Cómo empezar en UAM Connect</h2>
          <ol>
            {steps.map(([title, description], index) => (
              <li key={title}>
                <span className="text-sm font-semibold text-primary" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                <h3>{title}</h3>
                <p>{description}</p>
              </li>
            ))}
          </ol>
          <div className="campus-landing__actions">
            <Button asChild variant="link"><Link href="/privacidad">Aviso de privacidad</Link></Button>
          </div>
        </section>
        <section className="campus-landing__companies" aria-label="Para empresas">
          <p className="flex items-center gap-2 font-semibold text-uam-deep-dark"><Building2 size={19} aria-hidden="true" /> Para empresas</p>
          <div className="campus-landing__actions">
            <Button asChild variant="outline"><Link href="/company-terms">Registrar organización</Link></Button>
            <Button asChild variant="link"><Link href="/company-login">Acceso empresas</Link></Button>
          </div>
        </section>
      </main>
      <InstitutionalFooter />
    </div>
  );
}
