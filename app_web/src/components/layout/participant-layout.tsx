"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, ChevronDown, ChevronRight, LogOut, Menu, Search } from "lucide-react";
import { Popover } from "radix-ui";

import { BrandLogo } from "@/components/shared/brand-logo";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useSession } from "@/features/auth/context/session-provider";
import { ACCOUNT_PATH, NOTIFICATION_PREFERENCES_PATH, NOTIFICATIONS_PATH, PROFESSIONAL_PREFERENCES_PATH, SETTINGS_PATH } from "@/features/participant/notifications-api";
import { useParticipantNotifications } from "@/features/participant/notifications-provider";
import { jobsHref } from "@/features/participant/job-catalog-api";
import { ParticipantSidebar, type ParticipantDestinations, type ParticipantNavKey } from "./participant-sidebar";

const links = {
  home: "/student-dashboard", jobs: "/student-vacancies", applications: "/student-applications",
  profile: "/student-profile", notifications: NOTIFICATIONS_PATH, settings: SETTINGS_PATH, help: "/student-help",
} satisfies ParticipantDestinations;

const subpages: Record<string, [ParticipantNavKey, string]> = {
  "/student-vacancies/compare": ["jobs", "Comparación"],
  "/student-profile/edit": ["profile", "Editar perfil"],
  "/student-profile/completion": ["profile", "Completitud del perfil"],
  "/student-profile/experience": ["profile", "Experiencia y proyectos"],
  [PROFESSIONAL_PREFERENCES_PATH]: ["settings", "Preferencias profesionales"],
  [NOTIFICATION_PREFERENCES_PATH]: ["settings", "Preferencias de notificación"],
  [ACCOUNT_PATH]: ["settings", "Cuenta y seguridad"],
};

function currentSection(path: string): [ParticipantNavKey, string] {
  if (subpages[path]) return subpages[path];
  if (path.startsWith("/student-vacancies/companies/")) return ["jobs", "Perfil público de empresa"];
  if (path.startsWith("/student-vacancies/")) return ["jobs", "Detalle de vacante"];
  if (path === "/student-vacancies") return ["jobs", "Vacantes"];
  if (path.startsWith("/student-applications/")) return ["applications", "Seguimiento de postulación"];
  if (path === "/student-applications") return ["applications", "Postulaciones"];
  if (path.startsWith("/student-profile")) return ["profile", "Mi perfil"];
  if (path === NOTIFICATIONS_PATH) return ["notifications", "Notificaciones"];
  if (path === links.help) return ["help", "Ayuda"];
  if (path !== links.home) return ["settings", "Configuración"];
  return ["home", "Inicio"];
}

export function ParticipantLayout({ children }: { children: ReactNode }) {
  const { user, signOut, isSigningOut } = useSession();
  const pathname = usePathname();
  const [activeItem, section] = currentSection(pathname);
  const notifications = useParticipantNotifications();
  const unread = notifications?.error ? undefined : notifications?.inbox?.unreadCount;
  const [menuOpen, setMenuOpen] = useState(false);
  const menuDestination = useRef<string | null>(null);
  const name = [user?.firstName, user?.lastName].filter(Boolean).join(" ");
  const initials = [user?.firstName, user?.lastName].map((part) => part?.trim().slice(0, 1)).join("").toUpperCase() || "U";
  const role = user?.role === "ALUMNI" ? "Egresado UAM" : "Estudiante UAM";

  return (
    <div className={activeItem === "home" ? "participant-shell participant-shell--dashboard" : "participant-shell"}>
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
                className="campus-overlay campus-drawer"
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
          <div className="participant-topbar__path">
            <div className="flex items-center gap-2">Mi espacio <ChevronRight size={14} aria-hidden="true" /> <strong>{section}</strong></div>
          </div>
          {activeItem === "home" && <DashboardSearch />}
          <div className="participant-topbar__actions flex min-w-0 items-center justify-end gap-1">
          <Button asChild variant="ghost" size="icon" className="relative">
            <Link href={NOTIFICATIONS_PATH} aria-label={unread === undefined ? "Notificaciones" : `Notificaciones, ${unread} sin leer`}
              aria-current={activeItem === "notifications" ? "page" : undefined}>
              <Bell aria-hidden="true" />
              {Boolean(unread) && <span aria-hidden="true" className="absolute top-0 right-0 rounded-full bg-primary px-1 text-[0.625rem] font-semibold text-white">{unread! > 99 ? "99+" : unread}</span>}
            </Link>
          </Button>
          <Popover.Root>
            <Popover.Trigger asChild>
              <button type="button" className="participant-account">
                <span className="participant-account__initials" aria-hidden="true">{initials}</span>
                {" "}
                <span className="participant-account__identity">
                  <strong>{name || user?.email}</strong>
                  {" "}
                  <span>{role}</span>
                </span>
                {" "}
                <span className="sr-only">Abrir opciones de sesión</span>
                <ChevronDown className="hidden text-uam-muted md:block" size={15} aria-hidden="true" />
              </button>
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content align="end" sideOffset={8} collisionPadding={12} aria-label="Mi sesión"
                className="campus-overlay campus-account-popover grid gap-3">
                <div className="grid gap-1">
                  <p className="font-semibold text-uam-deep-dark">{name || "Mi sesión"}</p>
                  <p className="text-sm text-uam-muted">{user?.email}</p>
                  <p className="text-xs text-uam-muted">Tu sesión es privada en esta pestaña.</p>
                </div>
                <Button variant="secondary" loading={isSigningOut} onClick={() => void signOut("logged_out")}>
                  <LogOut aria-hidden="true" data-icon="inline-start" /> Cerrar sesión
                </Button>
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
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

function DashboardSearch() {
  const router = useRouter();
  const search = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onShortcut = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k" ||
          document.querySelector('[role="dialog"][aria-modal="true"], [data-slot="dialog-content"][data-state="open"]')) return;
      event.preventDefault();
      search.current?.focus();
    };
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = search.current?.value.trim();
    router.push(jobsHref(value ? new URLSearchParams({ search: value }) : undefined));
  }

  return <form className="participant-dashboard-search" role="search" aria-label="Buscar oportunidades" onSubmit={submit}>
    <input ref={search} type="search" name="search" maxLength={200} aria-label="Buscar vacantes, empresas o áreas"
      aria-keyshortcuts="Control+K Meta+K" placeholder="Buscar vacantes, empresas o áreas…" />
    <kbd aria-hidden="true">Ctrl + K</kbd>
    <button type="submit" aria-label="Buscar"><Search size={18} aria-hidden="true" /></button>
  </form>;
}
