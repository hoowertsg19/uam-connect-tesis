import Link from "next/link";
import type { CSSProperties } from "react";
import { Bell, BriefcaseBusiness, CircleHelp, ClipboardList, House, Settings, UserRound } from "lucide-react";

import { BrandLogo } from "@/components/shared/brand-logo";
import { cn } from "@/lib/utils";

const items = [
  { key: "home", label: "Inicio", icon: House },
  { key: "jobs", label: "Vacantes", icon: BriefcaseBusiness },
  { key: "applications", label: "Postulaciones", icon: ClipboardList },
  { key: "profile", label: "Mi perfil", icon: UserRound },
  { key: "notifications", label: "Notificaciones", icon: Bell },
  { key: "settings", label: "Configuración", icon: Settings },
  { key: "help", label: "Centro de ayuda", icon: CircleHelp },
] as const;

export type ParticipantNavKey = (typeof items)[number]["key"];
export type ParticipantDestinations = Partial<Record<ParticipantNavKey, string>>;

interface ParticipantSidebarProps {
  activeItem?: ParticipantNavKey;
  destinations?: ParticipantDestinations;
  unreadNotifications?: number;
  variant?: "sidebar" | "menu" | "bottom";
  onNavigate?: (href: string) => void;
}

export function ParticipantSidebar({
  activeItem = "home",
  destinations = { home: "/student-dashboard" },
  unreadNotifications = 0,
  variant = "sidebar",
  onNavigate,
}: ParticipantSidebarProps) {
  const bottom = variant === "bottom";
  const sidebar = variant === "sidebar";
  const visibleItems = bottom ? items.slice(0, 4) : items;

  return (
    <nav aria-label={bottom ? "Accesos del participante" : "Navegación de participante"} className={cn("participant-nav", `participant-nav--${variant}`)}>
      {sidebar && (
        <Link href="/student-dashboard" className="participant-nav__brand" aria-label="UAM Connect, Inicio">
          <BrandLogo decorative className="participant-nav__wordmark w-[162px] max-w-full" />
          <BrandLogo variant="jaguar" decorative className="participant-nav__jaguar w-10" />
        </Link>
      )}
      {!bottom && <p className="participant-nav__label">Mi espacio</p>}
      <ul style={{ "--campus-nav-index": items.findIndex(({ key }) => key === activeItem) } as CSSProperties}>
        {visibleItems.map(({ key, label, icon: Icon }, index) => {
          const href = destinations[key];
          const active = key === activeItem;
          const text = bottom && key === "applications" ? "Historial" : bottom && key === "profile" ? "Perfil" : label;
          const badge = key === "notifications" && unreadNotifications > 0 ? unreadNotifications : null;
          const accessibleLabel = badge === null ? text : [text, badge, "sin leer"].join(" ");
          const content = <><Icon aria-hidden="true" /><span>{text}{badge !== null && " "}</span>{badge !== null && <span aria-hidden="true" className="participant-nav__count">{badge}</span>}</>;
          const className = cn("participant-nav__item", active && "participant-nav__item--active");
          return (
            <li key={key} className={index === 5 ? "participant-nav__secondary" : undefined}>
              {href ? (
                <Link href={href} onClick={() => onNavigate?.(href)} aria-label={accessibleLabel}
                  title={sidebar ? accessibleLabel : undefined} aria-current={active ? "page" : undefined} className={className}>
                  {content}
                </Link>
              ) : (
                <span className={className} aria-label={accessibleLabel} aria-disabled="true" title="Disponible en una próxima fase">
                  {content}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {sidebar && (activeItem === "home" ? (
        <svg className="participant-dashboard-skyline" viewBox="0 0 260 150" fill="none" aria-hidden="true">
          <path d="M36 111V78l25-13 29 10v42m-29-52v47m31 2V34l36-15 33 15v94m-33-109v106m34-41 55-12v52M46 91l9-4m15 1 10 3m29-42 9-4m21 2 12 5m-42 19 9-4m21 2 12 5m-13 13 13 5m26 6 12-3m9-2 11-3"
            stroke="#b4dbde" strokeWidth="3" strokeLinejoin="round" />
          <path d="M0 102c23 0 31 18 60 21 30 4 43-10 69-8 25 2 45 17 72 17 25 0 45-15 59-24v42H0Z" fill="#eef8f8" />
          <path d="M0 119c23-5 49-8 76-4 41 6 57 27 98 28 38 1 66-7 86-20v27H0Z" fill="var(--campus-mist)" />
        </svg>
      ) : <p className="participant-nav__privacy">Sesión privada por pestaña</p>)}
    </nav>
  );
}
