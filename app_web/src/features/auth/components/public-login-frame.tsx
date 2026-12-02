import type { ReactNode } from "react";
import Image from "next/image";
import { BriefcaseBusiness, ChartNoAxesCombined, FileText, GraduationCap, UsersRound } from "lucide-react";

import { InstitutionalFooter } from "@/components/layout/institutional-footer";
import { PublicHeader, SkipToMainLink } from "@/components/layout/public-header";
import type { AuthPortalTrack } from "@/types/api";

import styles from "./public-login.module.css";

const loginArt = {
  participant: {
    icon: GraduationCap,
    badge: "Participante UAM",
    title: "Explora, postúlate",
    accent: "y crece profesionalmente.",
    description: "Encuentra pasantías y empleos, gestiona tus postulaciones y da el siguiente paso en tu carrera.",
    image: "/assets/participant/estudiante_imagine.png",
    benefits: [
      { icon: BriefcaseBusiness, title: "Oportunidades reales", text: "Pasantías y empleos de empresas aliadas." },
      { icon: FileText, title: "Postulación en línea", text: "Postúlate desde tu perfil de UAM Connect." },
      { icon: ChartNoAxesCombined, title: "Desarrollo profesional", text: "Fortalece tu experiencia y construye tu futuro." },
    ],
  },
  company: {
    icon: BriefcaseBusiness,
    badge: "Empresa",
    title: "Conecta con el",
    accent: "talento UAM.",
    description: "Publica tus vacantes, gestiona candidaturas y encuentra el talento que impulse el crecimiento de tu empresa.",
    image: "/assets/empresa/reclutador.png",
    benefits: [
      { icon: BriefcaseBusiness, title: "Publica oportunidades", text: "Crea y gestiona tus vacantes." },
      { icon: UsersRound, title: "Recibe candidaturas", text: "Conoce los perfiles del talento UAM." },
      { icon: ChartNoAxesCombined, title: "Encuentra talento", text: "Conecta con estudiantes y egresados de la UAM." },
    ],
  },
};

export function PublicLoginFrame({ children, track }: { children: ReactNode; track: AuthPortalTrack }) {
  const art = loginArt[track];
  const BadgeIcon = art.icon;

  return (
    <div className={styles.page}>
      <SkipToMainLink />
      <PublicHeader
        activeTrack={track}
        backHref="/role-selection"
        backLabel="Cambiar rol"
        logoHref="/"
        logoSize="public"
        className={styles.header}
      />

      <main id="main-content" tabIndex={-1} className={styles.layout}>
        <section className={styles.formPanel} aria-labelledby="auth-login-heading">
          {children}
        </section>

        <aside className={styles.art} data-track={track} aria-labelledby="public-login-art-heading">
          <div className={styles.artCopy}>
            <p className={styles.trackBadge}>
              <BadgeIcon aria-hidden="true" />
              {art.badge}
            </p>
            <h2 id="public-login-art-heading" className={styles.artTitle}>
              {art.title} <span>{art.accent}</span>
            </h2>
            <p className={styles.artDescription}>{art.description}</p>
            <ul className={styles.benefits}>
              {art.benefits.map(({ icon: Icon, title, text }) => (
                <li key={title}>
                  <span className={styles.benefitIcon}><Icon aria-hidden="true" /></span>
                  <div>
                    <strong>{title}</strong>
                    <p>{text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <svg className={styles.wave} viewBox="0 0 520 80" preserveAspectRatio="none" aria-hidden="true">
            <path fill="#9ce3e8" d="M0 10c76-5 87 51 174 20 90-34 128-17 195-5s104 5 151-15v70H0Z" />
            <path fill="#009aa7" d="M0 42c83-25 141 16 223 26s151-2 223-14c31-5 56-5 74-7v33H0Z" />
          </svg>
          <Image
            className={styles.artImage}
            src={art.image}
            alt=""
            width={1448}
            height={1086}
            sizes={track === "company"
              ? "(min-width: 80rem) 52vw, (min-width: 58rem) 46vw, (min-width: 45rem) 42rem, 100vw"
              : "(min-width: 58rem) 46vw, (min-width: 45rem) 42rem, 100vw"}
            loading="eager"
          />
        </aside>
      </main>

      <InstitutionalFooter className={styles.footer} />
    </div>
  );
}
