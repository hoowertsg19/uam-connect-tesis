import type { ReactNode } from "react";

import { CampusJaguar } from "@/components/layout/campus-jaguar";
import { InstitutionalFooter } from "@/components/layout/institutional-footer";
import { PublicHeader, SkipToMainLink } from "@/components/layout/public-header";

interface CampusAuthFrameProps {
  children: ReactNode;
  title: string;
  description: string;
  artFooter?: ReactNode;
  track?: "neutral" | "participant";
  showTrackLinks?: boolean;
  backHref?: string;
  backLabel?: string;
}

export function CampusAuthFrame({
  children,
  title,
  description,
  artFooter = "Universidad Americana · Bolsa de Trabajo Institucional",
  track = "participant",
  showTrackLinks = false,
  backHref,
  backLabel,
}: CampusAuthFrameProps) {
  return (
    <div className="campus-public">
      <SkipToMainLink />
      <PublicHeader activeTrack={track} backHref={backHref} backLabel={backLabel} showTrackLinks={showTrackLinks} showLoginButton={false} />
      <main id="main-content" tabIndex={-1} className="campus-auth">
        <div className="campus-auth__form campus-enter">{children}</div>
        <aside className="campus-auth__art" aria-label="Identidad institucional UAM Connect">
          <div className="campus-auth__art-copy">
            <h2>{title}</h2>
            <p>{description}</p>
          </div>
          <CampusJaguar priority />
          <p>{artFooter}</p>
        </aside>
      </main>
      <InstitutionalFooter />
    </div>
  );
}
