import Link from "next/link";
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
          <BrandLogo decorative className="participant-nav__wordmark w-[182px]" />
          <BrandLogo variant="jaguar" decorative className="participant-nav__jaguar w-10" />
        </Link>
      )}
      {!bottom && <p className="participant-nav__label">Mi espacio</p>}
      <ul>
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
                <Link href={href} onClick={() => onNavigate?.(href)} aria-label={accessibleLabel} aria-current={active ? "page" : undefined} className={className}>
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
      {sidebar && <p className="participant-nav__privacy">Sesión privada por pestaña</p>}
    </nav>
  );
}
