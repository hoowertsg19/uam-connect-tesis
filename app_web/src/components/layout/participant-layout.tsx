"use client";

import { useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Bell, LogOut, Menu } from "lucide-react";

import { BrandLogo } from "@/components/shared/brand-logo";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useSession } from "@/features/auth/context/session-provider";
import { NOTIFICATIONS_PATH, SETTINGS_PATH } from "@/features/participant/notifications-api";
import { useParticipantNotifications } from "@/features/participant/notifications-provider";
import { ParticipantSidebar, type ParticipantDestinations, type ParticipantNavKey } from "./participant-sidebar";

interface ParticipantLayoutProps {
  children: ReactNode;
  destinations: ParticipantDestinations;
  activeItem?: ParticipantNavKey;
  section?: string;
}

export function ParticipantLayout({ children, destinations, activeItem = "home", section = "Inicio" }: ParticipantLayoutProps) {
  const { user, signOut, isSigningOut } = useSession();
  const notifications = useParticipantNotifications();
  const unread = notifications?.error ? undefined : notifications?.inbox?.unreadCount;
  const links = { ...destinations, notifications: NOTIFICATIONS_PATH, settings: SETTINGS_PATH, help: "/student-help" };
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const menuDestination = useRef<string | null>(null);
  const name = [user?.firstName, user?.lastName].filter(Boolean).join(" ");
  const initials = [user?.firstName, user?.lastName].map((part) => part?.trim().slice(0, 1)).join("").toUpperCase() || "U";
  const role = user?.role === "ALUMNI" ? "Egresado UAM" : "Estudiante UAM";

  return (
    <div className="participant-shell">
      <a href="#contenido-participante" className="participant-skip">Saltar al contenido</a>
      <ParticipantSidebar activeItem={activeItem} destinations={links} unreadNotifications={unread} />
      <div className="participant-shell__workspace">
        <header className="participant-topbar">
          <div className="participant-topbar__menu">
            <Dialog open={menuOpen} onOpenChange={setMenuOpen}>
              <DialogTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Abrir menú"><Menu aria-hidden="true" /></Button>
              </DialogTrigger>
              <DialogContent
                aria-describedby={undefined}
                className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
                onCloseAutoFocus={(event) => {
                  const id = menuDestination.current;
                  menuDestination.current = null;
                  const destination = id && document.getElementById(id);
                  if (destination) {
                    event.preventDefault();
                    destination.focus();
                  }
                }}
              >
                <DialogTitle>Navegación</DialogTitle>
                <ParticipantSidebar
                  variant="menu"
                  activeItem={activeItem}
                  destinations={links}
                  unreadNotifications={unread}
                  onNavigate={(href) => {
                    menuDestination.current = href.split("#")[1] ?? null;
                    setMenuOpen(false);
                  }}
                />
              </DialogContent>
            </Dialog>
          </div>
          <Link href="/student-dashboard" aria-label="UAM Connect, Inicio" className="participant-topbar__logo">
            <BrandLogo decorative className="w-[128px] max-w-full" />
          </Link>
          <p className="participant-topbar__path">UAM Connect <span aria-hidden="true">/</span> Mi espacio <span aria-hidden="true">/</span> {section}</p>
          <div className="flex min-w-0 items-center justify-end gap-1">
          <Button asChild variant="ghost" size="icon" className="relative">
            <Link href={NOTIFICATIONS_PATH} aria-label={unread === undefined ? "Notificaciones" : `Notificaciones, ${unread} sin leer`}
              aria-current={activeItem === "notifications" ? "page" : undefined}>
              <Bell aria-hidden="true" />
              {Boolean(unread) && <span aria-hidden="true" className="absolute top-0 right-0 rounded-full bg-primary px-1 text-[0.625rem] font-semibold text-white">{unread! > 99 ? "99+" : unread}</span>}
            </Link>
          </Button>
          <Dialog open={accountOpen} onOpenChange={setAccountOpen}>
            <DialogTrigger asChild>
              <button type="button" className="participant-account">
                <span className="participant-account__initials">{initials}</span>
                {" "}
                <span className="participant-account__identity">
                  <strong>{name || user?.email}</strong>
                  {" "}
                  <span>{role}</span>
                </span>
                {" "}
                <span className="sr-only">Abrir opciones de sesión</span>
              </button>
            </DialogTrigger>
            <DialogContent aria-describedby={undefined} className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
              <DialogTitle>Mi sesión</DialogTitle>
              <p className="wrap-anywhere text-sm text-uam-muted">{user?.email}</p>
              <p className="text-sm text-uam-muted">Tu sesión es privada en esta pestaña.</p>
              <Button variant="secondary" loading={isSigningOut} onClick={() => void signOut("logged_out")}>
                <LogOut aria-hidden="true" data-icon="inline-start" /> Cerrar sesión
              </Button>
            </DialogContent>
          </Dialog>
          </div>
        </header>
        <main id="contenido-participante" tabIndex={-1} className="participant-main">
          {children}
        </main>
        <ParticipantSidebar variant="bottom" activeItem={activeItem} destinations={links} />
      </div>
    </div>
  );
}
