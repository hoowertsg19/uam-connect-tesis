import Image from "next/image";
import type { ReactNode } from "react";

import styles from "./dashboards.module.css";

const art = {
  student: { src: "/assets/participant/uam-estudiante-banner-separado.png", width: 1069, height: 493 },
  company: { src: "/assets/empresa/uam-empresa-banner-separado.png", width: 1278, height: 368 },
};

export function DashboardBanner({ portal, children }: { portal: keyof typeof art; children: ReactNode }) {
  return (
    <section className={styles.banner} data-portal={portal} aria-labelledby="dashboard-greeting">
      <div className={styles.bannerCopy}>{children}</div>
      <div className={styles.bannerArt} aria-hidden="true">
        <Image {...art[portal]} alt="" sizes="(max-width: 650px) 94vw, (min-width: 1200px) 38vw, 48vw"
          loading="eager" className={styles.bannerImage} />
      </div>
    </section>
  );
}
