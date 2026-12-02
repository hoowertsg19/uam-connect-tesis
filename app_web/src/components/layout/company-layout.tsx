"use client";

import { useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, ChevronDown, LogOut, Menu } from "lucide-react";

import { BrandLogo } from "@/components/shared/brand-logo";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { SessionGuard } from "@/features/auth/components/protected-route-guard";
import { useSession } from "@/features/auth/context/session-provider";
import { COMPANY_NOTIFICATIONS_PATH } from "@/features/company/notifications-api";
import { useCompanyNotifications } from "@/features/company/notifications-provider";
import { CompanyOperationGate } from "@/features/company/operation-gate";
import type { CompanyNavKey } from "@/types/company";

import { CompanySidebar } from "./company-sidebar";
import { CompanyContentLoading, CompanyPageHeader, type CompanySection } from "./company-workspace";

function companySection(pathname: string): { activeItem: CompanyNavKey; section: string; title?: string } {
  const [, route, resource, view, detail] = pathname.split("/");
  switch (route) {
    case "company-vacancies":
      if (!resource) return { activeItem: "vacancies", section: "Vacantes", title: "Gestión de vacantes" };
      if (resource === "new") return { activeItem: "vacancies", section: "Nueva vacante", title: "Define la oportunidad" };
      if (view === "applicants") {
        return { activeItem: "vacancies", section: detail ? "Evaluación de candidato" : "Postulantes de vacante" };
      }
      if (view === "compare") return { activeItem: "vacancies", section: "Comparación de candidatos" };
      if (view === "preview") return { activeItem: "vacancies", section: "Vista previa de vacante" };
      return { activeItem: "vacancies", section: "Detalle de vacante" };
    case "company-vacancy-preview": return { activeItem: "vacancies", section: "Vista previa" };
    case "company-applicants": return { activeItem: "applicants", section: "Candidatos", title: "Postulaciones recibidas" };
    case "company-notifications":
      return resource ? { activeItem: "notifications", section: "Detalle de notificación" }
        : { activeItem: "notifications", section: "Notificaciones", title: "Buzón de notificaciones" };
    case "company-profile": return { activeItem: "profile", section: "Perfil empresarial" };
    case "company-gallery": return { activeItem: "profile", section: "Galería empresarial", title: "Tu galería empresarial" };
    case "company-reports": return { activeItem: "reports", section: "Reportes", title: "Reportes de reclutamiento" };
    case "company-settings": return { activeItem: "settings", section: "Configuración", title: "Configuración y seguridad" };
    case "company-internships": return { activeItem: "dashboard", section: "Mis pasantes" };
    default: return { activeItem: "dashboard", section: "Inicio", title: "Panel de reclutamiento" };
  }
}

export function CompanyRouteLoading() {
  const pathname = usePathname();
  const { activeItem, section, title } = companySection(pathname);
  const visualSection: CompanySection | undefined = pathname === "/company-gallery" ? "gallery"
    : pathname === "/company-internships" ? "internships"
      : activeItem === "dashboard" || activeItem === "home" || activeItem === "help" ? undefined : activeItem;
  return (
    <div className="company-workspace" data-company-loading>
      <CompanyPageHeader title={title ?? section} section={visualSection} pending />
      <CompanyContentLoading title="Cargando la sección…" />
    </div>
  );
}

export function CompanyWorkspaceGuard({ children }: { children: ReactNode }) {
  return (
    <SessionGuard allowedRoles={["COMPANY"]} loginTrack="company">
      <CompanyLayout>
        <CompanyOperationGate pending={<CompanyRouteLoading />}>{children}</CompanyOperationGate>
      </CompanyLayout>
    </SessionGuard>
  );
}

export function CompanyLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { activeItem, section } = companySection(pathname);
  const isDashboard = pathname === "/company-dashboard";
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
    <div className={isDashboard ? "company-shell company-shell--dashboard" : "company-shell"}>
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
            <BrandLogo decorative className="w-[136px] max-w-full" />
          </Link>

          <p className="company-topbar__path">
            UAM Connect <span aria-hidden="true">/</span> Espacio empresa{" "}
            <span aria-hidden="true">/</span> <strong aria-current="page">{section}</strong>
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
                  <ChevronDown className="hidden size-4 text-uam-muted md:block" aria-hidden="true" />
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
