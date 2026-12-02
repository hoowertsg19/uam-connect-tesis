import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BriefcaseBusiness, GraduationCap, Pause, Play, ShieldCheck } from "lucide-react";

import { SkipToMainLink } from "@/components/layout/public-header";
import { BrandLogo } from "@/components/shared/brand-logo";

import styles from "./role-selection-view.module.css";

export function RoleSelectionView() {
  return (
    <div className={styles.page}>
      <SkipToMainLink />
      <header className={styles.header}>
        <Link href="/" className={styles.homeLink} aria-label="Volver al inicio" prefetch={false}>
          <BrandLogo size="public" className="min-w-0 shrink" decorative priority />
        </Link>
        <p className={styles.motto}>
          <GraduationCap aria-hidden="true" />
          Tu próximo paso comienza aquí
        </p>
      </header>

      <main id="main-content" tabIndex={-1} className={styles.stage}>
        <div className={styles.campusIntro}>
          <p className={styles.heading}>
            Conecta con <span>tu próximo paso.</span>
          </p>
          <p className={styles.description}>
            Un espacio para crecer, descubrir oportunidades y conectar el talento UAM con el mundo laboral.
          </p>
        </div>

        <section className={styles.panel} aria-labelledby="role-selection-heading">
          <div className={styles.panelIntro}>
            <p className={styles.eyebrow}>Bienvenido a UAM Connect</p>
            <h1 id="role-selection-heading" className={styles.heading}>
              ¿Cómo quieres <span>ingresar?</span>
            </h1>
            <p className={styles.description}>Elige tu perfil y descubre lo que tenemos para ti.</p>
          </div>

          <nav className={styles.roles} aria-label="Selección de espacio de acceso">
            <Link className={styles.role} href="/login">
              <span className={styles.roleIcon}>
                <GraduationCap aria-hidden="true" />
              </span>
              <span className={styles.roleCopy}>
                <strong>Participante UAM</strong>
                <small>Estudiantes y egresados de la UAM</small>
              </span>
              <ArrowRight className={styles.arrow} aria-hidden="true" />
            </Link>
            <Link className={styles.role} href="/company-login">
              <span className={styles.roleIcon}>
                <BriefcaseBusiness aria-hidden="true" />
              </span>
              <span className={styles.roleCopy}>
                <strong>Empresa</strong>
                <small>Publica vacantes y encuentra talento</small>
              </span>
              <ArrowRight className={styles.arrow} aria-hidden="true" />
            </Link>
          </nav>

          <div className={styles.note}>
            <ShieldCheck aria-hidden="true" />
            <p>
              Tus datos se protegen según los permisos de tu cuenta.
              <br />
              Cada pestaña mantiene una sesión independiente.
            </p>
          </div>
        </section>

        <Image
          className={styles.campus}
          src="/assets/logos/edifico_m.png"
          alt=""
          width={1536}
          height={1024}
          sizes="(min-width: 56rem) 53vw, 100vw"
          loading="eager"
          fetchPriority="high"
        />

        <input
          id="role-wave-pause"
          type="checkbox"
          className={styles.waveToggle}
          aria-label="Pausar animación de las olas"
        />
        <label htmlFor="role-wave-pause" className={styles.waveControl}>
          <Pause className={styles.pauseIcon} aria-hidden="true" />
          <Play className={styles.playIcon} aria-hidden="true" />
        </label>
        <svg
          className={styles.waves}
          viewBox="0 0 1672 160"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="role-wave-middle" x2="1" y2="0.22">
              <stop stopColor="#75dce2" />
              <stop offset="0.55" stopColor="#31b6c2" />
              <stop offset="1" stopColor="#83e0e4" />
            </linearGradient>
            <linearGradient id="role-wave-front" x2="1" y2="0.34">
              <stop stopColor="#008e9a" />
              <stop offset="0.54" stopColor="#009faa" />
              <stop offset="1" stopColor="#008c9b" />
            </linearGradient>
          </defs>
          <path
            className={styles.waveBack}
            fill="#bceff0"
            d="M-120 99C18 51 114 135 303 118C474 104 567 78 687 44C803 12 860 14 941 60C1032 112 1090 131 1205 116C1381 98 1537 19 1693 55Q1744 63 1792 81V210H-120Z"
          />
          <path
            className={styles.waveMiddle}
            fill="url(#role-wave-middle)"
            d="M-120 105C51 77 157 148 333 133C502 119 614 99 732 72C859 42 916 117 1019 147C1130 179 1255 120 1354 87C1528 30 1596 43 1694 68Q1740 77 1792 97V210H-120Z"
          />
          <path
            className={styles.waveFront}
            fill="url(#role-wave-front)"
            d="M-120 109C36 16 105 101 227 132C403 178 513 111 667 107C827 102 892 160 1084 150C1253 142 1345 131 1500 98C1629 71 1713 68 1792 105V210H-120Z"
          />
        </svg>
      </main>
    </div>
  );
}
