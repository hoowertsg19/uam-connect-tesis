import * as React from "react";
import Link from "next/link";
import {
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  HelpCircle,
  Home,
  Lock,
  Settings,
  Users,
} from "lucide-react";

import { BrandLogo } from "@/components/shared/brand-logo";
import { cn } from "@/lib/utils";
import type { CompanyNavKey } from "@/types/company";

export type { CompanyNavKey };

export interface CompanySidebarProps {
  activeItem?: CompanyNavKey;
  unreadNotifications?: number;
  variant?: "sidebar" | "menu" | "bottom";
  onNavigate?: (href: string) => void;
  className?: string;
}

const PRIMARY_ITEMS: Array<{
  key: Exclude<CompanyNavKey, "home" | "settings" | "help">;
  label: string;
  mobileLabel: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    key: "dashboard",
    label: "Inicio",
    mobileLabel: "Inicio",
    href: "/company-dashboard",
    icon: Home,
  },
  {
    key: "vacancies",
    label: "Vacantes",
    mobileLabel: "Vacantes",
    href: "/company-vacancies",
    icon: Briefcase,
  },
  {
    key: "applicants",
    label: "Candidatos",
    mobileLabel: "Candidatos",
    href: "/company-applicants",
    icon: Users,
  },
  {
    key: "notifications",
    label: "Notificaciones",
    mobileLabel: "Avisos",
    href: "/company-notifications",
    icon: Bell,
  },
  {
    key: "profile",
    label: "Perfil empresarial",
    mobileLabel: "Perfil",
    href: "/company-profile",
    icon: Building2,
  },
  {
    key: "reports",
    label: "Reportes",
    mobileLabel: "Reportes",
    href: "/company-reports",
    icon: BarChart3,
  },
];

const SECONDARY_ITEMS: Array<{
  key: "settings" | "help";
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    key: "settings",
    label: "Configuración",
    href: "/company-settings",
    icon: Settings,
  },
  {
    key: "help",
    label: "Ayuda",
    href: "/company-settings#ayuda",
    icon: HelpCircle,
  },
];

export function CompanySidebar({
  activeItem = "dashboard",
  unreadNotifications = 0,
  variant = "sidebar",
  onNavigate,
  className,
}: CompanySidebarProps) {
  const normalizedActive = activeItem === "home" ? "dashboard" : activeItem;
  const bottom = variant === "bottom";
  const sidebar = variant === "sidebar";
  const visiblePrimary = bottom ? PRIMARY_ITEMS.slice(0, 4) : PRIMARY_ITEMS;

  return (
    <nav
      aria-label={bottom ? "Accesos rápidos empresa" : "Navegación empresarial"}
      className={cn("company-nav", `company-nav--${variant}`, className)}
    >
      {sidebar && (
        <Link
          href="/company-dashboard"
          className="company-nav__brand block"
          aria-label="UAM Connect Empresas, Inicio"
        >
          <BrandLogo variant="business" decorative className="company-nav__wordmark w-[184px]" />
          <BrandLogo variant="jaguar" decorative className="company-nav__jaguar w-10" />
        </Link>
      )}

      {!bottom && <p className="company-nav__label">Espacio empresa</p>}

      <ul>
        {visiblePrimary.map((item) => {
          const Icon = item.icon;
          const active = item.key === normalizedActive;
          const label = bottom ? item.mobileLabel : item.label;
          const badgeCount =
            item.key === "notifications" && unreadNotifications > 0
              ? unreadNotifications > 99
                ? "99+"
                : String(unreadNotifications)
              : null;

          return (
            <li key={item.key}>
              <Link
                href={item.href}
                onClick={() => onNavigate?.(item.href)}
                aria-label={
                  item.key === "notifications" && unreadNotifications > 0
                    ? `${label}, ${unreadNotifications} sin leer`
                    : label
                }
                aria-current={active ? "page" : undefined}
                className={cn(
                  "company-nav__item",
                  active && "company-nav__item--active",
                )}
              >
                <Icon aria-hidden="true" />
                <span>{label}</span>
                {badgeCount && !bottom && (
                  <span aria-hidden="true" className="company-nav__count">
                    {badgeCount}
                  </span>
                )}
              </Link>
            </li>
          );
        })}

        {!bottom &&
          SECONDARY_ITEMS.map((item, index) => {
            const Icon = item.icon;
            const active = item.key === normalizedActive;
            return (
              <li
                key={item.key}
                className={index === 0 ? "company-nav__secondary" : undefined}
              >
                <Link
                  href={item.href}
                  onClick={() => onNavigate?.(item.href)}
                  aria-label={item.label}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "company-nav__item",
                    active && "company-nav__item--active",
                  )}
                >
                  <Icon aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              </li>
            );
          })}
      </ul>

      {sidebar && (
        <div className="company-nav__privacy">
          <Lock className="size-3.5 shrink-0 text-[#007A87]" aria-hidden="true" />
          <span>Sesión privada por pestaña</span>
        </div>
      )}
    </nav>
  );
}
