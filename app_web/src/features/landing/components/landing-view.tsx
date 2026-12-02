import Link from "next/link";
import { ArrowRight, GraduationCap } from "lucide-react";

import { SkipToMainLink } from "@/components/layout/public-header";
import { BrandLogo } from "@/components/shared/brand-logo";
import { Button } from "@/components/ui/button";

import { CampusScene } from "./campus-scene";
import styles from "../styles/landing.module.css";

export function LandingView() {
  return (
    <div className={styles.page}>
      <SkipToMainLink />
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <BrandLogo size="public" className="max-w-full" priority />
          <p className={styles.institution}>
            <GraduationCap aria-hidden="true" />
            Bolsa de trabajo institucional
          </p>
        </div>
      </header>

      <main className={styles.main} id="main-content" tabIndex={-1}>
        <section className={styles.intro} aria-labelledby="landing-title">
          <p className={styles.kicker}>Tu próximo paso comienza aquí</p>
          <h1 id="landing-title">
            Tu talento merece <span>grandes oportunidades.</span>
          </h1>
          <p className={styles.lead}>
            Conectamos a estudiantes y egresados de la Universidad Americana con empresas que
            ofrecen oportunidades de empleo y pasantías.
          </p>
          <Button asChild size="lg" className={styles.cta}>
            <Link href="/role-selection" prefetch={false}>
              Comenzar ahora <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </section>
        <CampusScene />
      </main>
    </div>
  );
}
