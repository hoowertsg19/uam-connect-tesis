"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  LayoutDashboard,
  Building2,
  BriefcaseBusiness,
  Users,
  LogOut,
  Bell,
  Settings,
  Menu,
  ChartNoAxesCombined,
  History,
  Activity,
  ArrowUpRight,
  CheckCheck,
  ShieldCheck,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import {
  AdminError,
  AdminLoading,
  AdminEmpty,
  errorMessage,
} from "@/components/admin/admin-ui";
import {
  getMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  getCurrentUser,
  logoutAdmin,
  adminDestination,
  type Notification,
} from "@/lib/apiClient";
import { notificationDestination } from "@/lib/dashboardState";
import { dateTime, readableText } from "@/lib/adminPresentation";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const NAV_ITEMS = [
  { label: "Inicio", href: "/dashboard", icon: LayoutDashboard },
  { label: "Empresas", href: "/dashboard/empresas", icon: Building2 },
  { label: "Vacantes", href: "/dashboard/vacantes", icon: BriefcaseBusiness },
  { label: "Participantes", href: "/dashboard/usuarios", icon: Users },
  {
    label: "Reportes e indicadores",
    href: "/dashboard/reportes",
    icon: ChartNoAxesCombined,
  },
];
const MANAGEMENT = [
  {
    label: "Estado del servicio",
    href: "/dashboard/operacion",
    icon: Activity,
  },
  { label: "Actividad", href: "/dashboard/actividad", icon: History },
  { label: "Configuración", href: "/dashboard/configuracion", icon: Settings },
];
function Brand() {
  const [failed, setFailed] = useState(false);
  return (
    <Link
      href="/dashboard"
      className="flex items-center gap-3 py-1"
      aria-label="UAM Connect, ir a Inicio"
    >
      {!failed && (
        <Image
          src="/assets/uam_panel_logo.png"
          width={176}
          height={44}
          unoptimized
          loading="eager"
          alt=""
          className="h-11 max-w-44 object-contain"
          onError={() => setFailed(true)}
        />
      )}{" "}
      {failed && (
        <span className="text-xl font-bold text-primary">UAM Connect</span>
      )}
    </Link>
  );
}
function Navigation({
  onNavigate,
  onLogout,
}: {
  onNavigate?: () => void;
  onLogout: () => void;
}) {
  const pathname = usePathname();
  const active = (href: string) =>
    pathname === href ||
    (href !== "/dashboard" && pathname.startsWith(href + "/"));
  return (
    <div className="flex h-full min-h-0 flex-col gap-7 px-4 py-6">
      <div className="px-3">
        <Brand />
        <p className="mt-3 text-xs text-muted-foreground">
          Centro de gestión institucional
        </p>
      </div>
      <nav aria-label="Navegación principal" className="flex-1 overflow-y-auto">
        <p className="admin-nav-caption">ESPACIO DE TRABAJO</p>
        <div className="mt-3 grid gap-1">
          {NAV_ITEMS.map(({ label, href, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              onClick={onNavigate}
              className={cn("admin-nav-item", active(href) && "is-active")}
              aria-current={active(href) ? "page" : undefined}
            >
              <Icon aria-hidden="true" />
              {label}
              {active(href) && (
                <span className="ml-auto size-1.5 rounded-full bg-primary" />
              )}
            </Link>
          ))}
        </div>
        <p className="admin-nav-caption mt-8">ADMINISTRACIÓN</p>
        <div className="mt-3 grid gap-1">
          {MANAGEMENT.map(({ label, href, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              onClick={onNavigate}
              className={cn("admin-nav-item", active(href) && "is-active")}
              aria-current={active(href) ? "page" : undefined}
            >
              <Icon aria-hidden="true" />
              {label}
            </Link>
          ))}
        </div>
      </nav>
      <div className="grid gap-4">
        <div className="flex items-start gap-2 rounded-2xl bg-secondary p-3 text-xs text-secondary-foreground">
          <ShieldCheck className="mt-0.5 size-4 shrink-0" />
          <p>
            <strong className="block font-semibold">
              Acceso administrativo
            </strong>
            <span className="mt-1 block leading-relaxed">
              Gestiona cada decisión con información clara y verificable.
            </span>
          </p>
        </div>
        <Separator />
        <Button variant="ghost" onClick={onLogout} className="justify-start">
          <LogOut data-icon="inline-start" />
          Cerrar sesión
        </Button>
      </div>
    </div>
  );
}
function Notifications() {
  const [open, setOpen] = useState(false),
    [items, setItems] = useState<Notification[]>([]),
    [unread, setUnread] = useState(0),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const busy = useRef(false),
    reading = useRef(false),
    live = useRef(true),
    router = useRouter();
  const [marking, setMarking] = useState(false);
  const load = useCallback(() => {
    if (busy.current || document.hidden) return;
    busy.current = true;
    return getMyNotifications()
      .then((result) => {
        if (live.current) {
          setItems(result.notifications);
          setUnread(result.unreadCount);
          setError("");
        }
      })
      .catch((error) => {
        if (live.current)
          setError(errorMessage(error, "No pudimos consultar tus avisos."));
      })
      .finally(() => {
        busy.current = false;
        if (live.current) setLoading(false);
      });
  }, []);

  useEffect(() => {
    live.current = true;
    void load();
    const interval = setInterval(() => void load(), 30000);
    const focus = () => {
      if (!document.hidden) void load();
    };
    document.addEventListener("visibilitychange", focus);
    return () => {
      live.current = false;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", focus);
    };
  }, [load]);
  async function read(item: Notification) {
    if (reading.current) return;
    reading.current = true;
    try {
      if (!item.isRead) {
        await markNotificationRead(item.id);
        setItems((previous) =>
          previous.map((n) => (n.id === item.id ? { ...n, isRead: true } : n)),
        );
        setUnread((n) => Math.max(0, n - 1));
      }
      const destination = notificationDestination(item);
      if (destination) {
        setOpen(false);
        router.push(destination);
      }
    } catch (e) {
      toast.error("El aviso sigue pendiente", {
        description: errorMessage(
          e,
          "No pudimos marcarlo como leído. Vuelve a intentarlo.",
        ),
      });
    } finally {
      reading.current = false;
    }
  }
  async function readAll() {
    if (reading.current) return;
    reading.current = true;
    setMarking(true);
    try {
      await markAllNotificationsRead();
      setItems((previous) => previous.map((n) => ({ ...n, isRead: true })));
      setUnread(0);
    } catch (e) {
      toast.error("No pudimos actualizar tus avisos", {
        description: errorMessage(e, "Vuelve a intentarlo."),
      });
    } finally {
      reading.current = false;
      setMarking(false);
    }
  }
  return (
    <Sheet
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        if (value) void load();
      }}
    >
      <Button
        variant="outline"
        size="icon-lg"
        aria-label={
          unread ? `Notificaciones, ${unread} sin leer` : "Notificaciones"
        }
        onClick={() => setOpen(true)}
        className="relative"
      >
        <Bell />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] text-white">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </Button>
      <SheetContent className="w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Notificaciones</SheetTitle>
          <SheetDescription>
            Avisos y solicitudes que requieren tu atención.
          </SheetDescription>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto px-5 pb-6">
          <Button
            variant="secondary"
            className="mb-5"
            onClick={() => void readAll()}
            disabled={!unread || marking}
          >
            {marking ? <Loader2 className="animate-spin" /> : <CheckCheck />}
            Marcar todas como leídas
          </Button>
          {error ? (
            <AdminError message={error} onRetry={() => void load()} />
          ) : loading ? (
            <AdminLoading />
          ) : !items.length ? (
            <AdminEmpty
              title="Tu buzón está al día"
              description="Aquí aparecerán nuevas solicitudes y avisos del panel."
            />
          ) : (
            <div className="grid gap-3">
              {items.map((item) => (
                <button
                  key={item.id}
                  onClick={() => void read(item)}
                  className={cn(
                    "admin-notification",
                    !item.isRead && "is-unread",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant={item.isRead ? "outline" : "secondary"}>
                      {item.isRead ? "Leída" : "Sin leer"}
                    </Badge>
                    {notificationDestination(item) && (
                      <ArrowUpRight className="size-4" />
                    )}
                  </div>
                  <p className="mt-3 text-sm leading-relaxed">
                    {readableText(item.message)}
                  </p>
                  <time className="mt-2 block text-xs text-muted-foreground">
                    {dateTime(item.createdAt)}
                  </time>
                </button>
              ))}
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter(),
    pathname = usePathname();
  const [authorized, setAuthorized] = useState(false),
    [adminName, setAdminName] = useState("Coordinación UAM"),
    [error, setError] = useState(""),
    [menu, setMenu] = useState(false),
    [logout, setLogout] = useState(false),
    [exiting, setExiting] = useState(false);
  const exitLock = useRef(false);
  const menuContent = useRef<HTMLDivElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const verify = useCallback(
    () =>
      getCurrentUser()
        .then(async (user) => {
          const destination = adminDestination(user);
          if (destination !== "/dashboard") {
            if (destination === "/") await logoutAdmin();
            router.replace(destination);
            return;
          }
          setAdminName(
            [user.firstName, user.lastName].filter(Boolean).join(" ") ||
              "Coordinación UAM",
          );
          setAuthorized(true);
        })
        .catch((error) =>
          setError(
            errorMessage(
              error,
              "No pudimos validar tu sesión. Vuelve a intentarlo.",
            ),
          ),
        ),
    [router],
  );

  useEffect(() => {
    const expire = () => {
      setAuthorized(false);
      router.replace("/");
    };
    const password = () => {
      setAuthorized(false);
      router.replace("/cambiar-contrasena");
    };
    window.addEventListener("uam:session-expired", expire);
    window.addEventListener("uam:password-required", password);
    void verify();
    return () => {
      window.removeEventListener("uam:session-expired", expire);
      window.removeEventListener("uam:password-required", password);
    };
  }, [verify, router]);
  async function signOut() {
    if (exitLock.current) return;
    exitLock.current = true;
    setExiting(true);
    try {
      await logoutAdmin();
      setAuthorized(false);
      router.replace("/");
    } catch {
      toast.error("No pudimos cerrar la sesión. Vuelve a intentarlo.");
      exitLock.current = false;
      setExiting(false);
    }
  }
  if (!authorized)
    return (
      <main className="mx-auto grid min-h-dvh w-full max-w-lg content-center gap-6 p-6">
        {pathname === "/dashboard/reportes" && <h1 className="text-xl font-semibold">Reportes e indicadores</h1>}
        {error ? (
          <AdminError message={error} onRetry={() => void verify()} />
        ) : (
          <AdminLoading rows={2} />
        )}
      </main>
    );
  const title =
    [...NAV_ITEMS, ...MANAGEMENT].find(
      (item) =>
        item.href === pathname ||
        (item.href !== "/dashboard" && pathname.startsWith(item.href + "/")),
    )?.label ?? "Administración";
  return (
    <div className="admin-shell">
      <a href="#main-content" className="admin-skip-link">
        Ir al contenido
      </a>
      <aside className="admin-sidebar hidden lg:flex">
        <Navigation onLogout={() => setLogout(true)} />
      </aside>
      <Sheet open={menu} onOpenChange={setMenu}>
        <SheetContent
          ref={menuContent}
          side="left"
          className="w-72 p-0"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            menuContent.current
              ?.querySelector<HTMLAnchorElement>("nav a")
              ?.focus();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            menuButton.current?.focus();
          }}
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Menú principal</SheetTitle>
            <SheetDescription>
              Secciones del panel de administración.
            </SheetDescription>
          </SheetHeader>
          <Navigation
            onNavigate={() => setMenu(false)}
            onLogout={() => {
              setMenu(false);
              setLogout(true);
            }}
          />
        </SheetContent>
      </Sheet>
      <div className="min-w-0 flex-1">
        <header className="admin-topbar">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              variant="ghost"
              size="icon-lg"
              className="lg:hidden"
              onClick={() => setMenu(true)}
              ref={menuButton}
              aria-label="Abrir menú de navegación"
            >
              <Menu />
            </Button>
            <div>
              <p className="hidden text-xs text-muted-foreground sm:block">
                UAM Connect / Administración
              </p>
              <p className="text-sm font-semibold">{title}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <Notifications />
            <Separator orientation="vertical" className="hidden h-8 sm:block" />
            <Link
              href="/dashboard/configuracion"
              className="flex items-center gap-3 rounded-xl p-1 focus-visible:outline-2 focus-visible:outline-primary"
            >
              <span className="sr-only">Mi cuenta y configuración de </span>
              <span className="sr-only text-right sm:not-sr-only sm:block">
                <strong className="block text-xs font-semibold">
                  {adminName}
                </strong>
                <span className="text-[11px] text-muted-foreground">
                  Administrador
                </span>
              </span>
              <Avatar className="size-10" aria-hidden="true">
                <AvatarFallback>
                  {adminName
                    .split(" ")
                    .slice(0, 2)
                    .map((n) => n[0])
                    .join("")
                    .toUpperCase()}
                </AvatarFallback>
              </Avatar>
            </Link>
          </div>
        </header>
        <main id="main-content" tabIndex={-1} className="admin-main">
          <div key={pathname} className="admin-page-enter">
            {children}
          </div>
        </main>
      </div>
      <AlertDialog open={logout} onOpenChange={setLogout}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Cerrar sesión?</AlertDialogTitle>
            <AlertDialogDescription>
              Podrás volver a entrar con tu cuenta administrativa.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={exiting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={exiting}
              onClick={(e) => {
                e.preventDefault();
                void signOut();
              }}
            >
              {exiting ? "Cerrando sesión…" : "Cerrar sesión"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
