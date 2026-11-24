"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Bell, LogOut, Menu } from "lucide-react";

import { BrandLogo } from "@/components/shared/brand-logo";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useSession } from "@/features/auth/context/session-provider";
import { COMPANY_NOTIFICATIONS_PATH } from "@/features/company/notifications-api";
import { useCompanyNotifications } from "@/features/company/notifications-provider";
import type { CompanyLayoutProps } from "@/types/company";

import { CompanySidebar } from "./company-sidebar";

export function CompanyLayout({
  children,
  activeItem = "dashboard",
  section = "Inicio",
}: CompanyLayoutProps) {
  const { user, signOut, isSigningOut } = useSession();
  const notifications = useCompanyNotifications();
  const unread = notifications?.error ? undefined : notifications?.unreadCount;

  const [menuOpen, setMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const menuDestination = useRef<string | null>(null);

  const displayName =
    [user?.firstName, user?.lastName].filter(Boolean).join(" ").trim() ||
    user?.email ||
    "Empresa aliada";
  const initials =
    displayName
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.slice(0, 1))
      .join("")
      .toUpperCase() || "E";

  return (
    <div className="company-shell">
      <a href="#contenido-empresa" className="company-skip">
        Saltar al contenido
      </a>
      <CompanySidebar activeItem={activeItem} unreadNotifications={unread} />
      <div className="company-shell__workspace">
        <header className="company-topbar">
          <div className="company-topbar__menu">
            <Dialog open={menuOpen} onOpenChange={setMenuOpen}>
              <DialogTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Abrir menú empresarial">
                  <Menu aria-hidden="true" />
                </Button>
              </DialogTrigger>
              <DialogContent
                aria-describedby={undefined}
                className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
                onCloseAutoFocus={(event) => {
                  const id = menuDestination.current;
                  menuDestination.current = null;
                  const destination = id ? document.getElementById(id) : null;
                  if (destination) {
                    event.preventDefault();
                    destination.focus();
                  }
                }}
              >
                <DialogTitle>Navegación empresarial</DialogTitle>
                <CompanySidebar
                  variant="menu"
                  activeItem={activeItem}
                  unreadNotifications={unread}
                  onNavigate={(href) => {
                    menuDestination.current = href.split("#")[1] ?? null;
                    setMenuOpen(false);
                  }}
                />
              </DialogContent>
            </Dialog>
          </div>

          <Link
            href="/company-dashboard"
            aria-label="UAM Connect Empresas, Inicio"
            className="company-topbar__logo"
          >
            <BrandLogo variant="business" decorative className="w-[136px] max-w-full" />
          </Link>

          <p className="company-topbar__path">
            UAM Connect <span aria-hidden="true">/</span> Espacio empresa{" "}
            <span aria-hidden="true">/</span> {section}
          </p>

          <div className="flex min-w-0 items-center justify-end gap-1">
            <Button asChild variant="ghost" size="icon" className="relative">
              <Link
                href={COMPANY_NOTIFICATIONS_PATH}
                aria-label={
                  unread === undefined
                    ? "Notificaciones empresariales"
                    : `Notificaciones empresariales, ${unread} sin leer`
                }
                aria-current={activeItem === "notifications" ? "page" : undefined}
              >
                <Bell aria-hidden="true" />
                {Boolean(unread) && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 right-0 rounded-full bg-primary px-1 text-[0.625rem] font-semibold text-white"
                  >
                    {unread! > 99 ? "99+" : unread}
                  </span>
                )}
              </Link>
            </Button>

            <Dialog open={accountOpen} onOpenChange={setAccountOpen}>
              <DialogTrigger asChild>
                <button
                  type="button"
                  className="company-account"
                  aria-label="Abrir opciones de sesión empresarial"
                >
                  <span className="company-account__initials" aria-hidden="true">
                    {initials}
                  </span>
                  <span className="company-account__identity">
                    <strong className="max-w-[180px] truncate">{displayName}</strong>
                    <span>Empresa aliada</span>
                  </span>
                </button>
              </DialogTrigger>
              <DialogContent
                aria-describedby={undefined}
                className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
              >
                <DialogTitle>Sesión empresarial</DialogTitle>
                <p className="wrap-anywhere text-sm text-uam-muted">{user?.email}</p>
                <p className="text-sm text-uam-muted">
                  Tu sesión empresarial es privada en esta pestaña (D02).
                </p>
                <div className="flex flex-wrap gap-2 pt-2">
                  <Button asChild variant="outline" onClick={() => setAccountOpen(false)}>
                    <Link href="/company-settings">Configuración y seguridad</Link>
                  </Button>
                  <Button
                    variant="secondary"
                    loading={isSigningOut}
                    onClick={() => void signOut("logged_out")}
                  >
                    <LogOut aria-hidden="true" data-icon="inline-start" /> Cerrar sesión
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </header>

        <main id="contenido-empresa" tabIndex={-1} className="company-main">
          {children}
        </main>

        <CompanySidebar variant="bottom" activeItem={activeItem} unreadNotifications={unread} />
      </div>
    </div>
  );
}
