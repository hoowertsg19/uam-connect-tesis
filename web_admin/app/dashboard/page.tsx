"use client";
import { AttentionQueue } from "@/components/admin/attention-queue";
import Link from "next/link";
import { useEffect } from "react";
import {
  ArrowUpRight,
  Building2,
  BriefcaseBusiness,
  Users,
  CheckCircle2,
  RefreshCw,
  History,
  ChartNoAxesCombined,
  ArrowRight,
  ClipboardCheck,
} from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  AdminError,
  AdminLoading,
  AdminEmpty,
  AdminMetric,
  useAdminQuery,
} from "@/components/admin/admin-ui";
import { getDashboardMetrics, type DashboardStats } from "@/lib/apiClient";
import {
  dateTime,
  eventLabel,
  sourceLabel,
  number,
  readableText,
} from "@/lib/adminPresentation";

function WeeklyActivity({ data }: { data: DashboardStats["weeklyChartData"] }) {
  const max = Math.max(
    1,
    ...data.flatMap((day) => [day.publicadas, day.aplicaciones]),
  );
  const hasActivity = data.some((day) => day.publicadas || day.aplicaciones);
  return (
    <Card className="h-full">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>La semana en movimiento</CardTitle>
            <CardDescription className="mt-1">
              Publicaciones y postulaciones de los últimos siete días.
            </CardDescription>
          </div>
          <Badge variant="secondary">Últimos 7 días</Badge>
        </div>
      </CardHeader>
      <CardContent>
        {!hasActivity ? (
          <AdminEmpty
            title="Una semana por comenzar"
            description="Las publicaciones y postulaciones aparecerán aquí cuando se registren."
          />
        ) : (
          <>
            <div className="admin-week-chart" aria-hidden="true">
              {data.map((day, i) => (
                <div className="admin-chart-day" key={i}>
                  <div className="admin-chart-bars">
                    <div
                      className="admin-chart-bar"
                      style={{
                        height: `${Math.max(day.publicadas ? 4 : 0, (day.publicadas / max) * 100)}%`,
                      }}
                      title={`${day.publicadas} publicaciones`}
                    />
                    <div
                      className="admin-chart-bar is-secondary"
                      style={{
                        height: `${Math.max(day.aplicaciones ? 4 : 0, (day.aplicaciones / max) * 100)}%`,
                      }}
                      title={`${day.aplicaciones} postulaciones`}
                    />
                  </div>
                  <span>{day.name}</span>
                </div>
              ))}
            </div>
            <table className="sr-only">
              <caption>Actividad de los últimos siete días</caption>
              <thead>
                <tr>
                  <th>Día</th>
                  <th>Publicaciones</th>
                  <th>Postulaciones</th>
                </tr>
              </thead>
              <tbody>
                {data.map((day, i) => (
                  <tr key={i}>
                    <th>{day.name}</th>
                    <td>{day.publicadas}</td>
                    <td>{day.aplicaciones}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-6 flex flex-wrap gap-5 text-xs text-muted-foreground">
              <span className="flex items-center gap-2">
                <i className="size-2.5 rounded-full bg-primary" />
                Publicaciones
              </span>
              <span className="flex items-center gap-2">
                <i className="size-2.5 rounded-full bg-slate-300" />
                Postulaciones
              </span>
            </div>
          </>
        )}
      </CardContent>
      <CardFooter>
        <Button asChild variant="link">
          <Link href="/dashboard/reportes">
            Explorar reportes
            <ArrowRight data-icon="inline-end" />
          </Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
export default function DashboardPage() {
  const {
    data: stats,
    loading,
    error,
    refresh,
  } = useAdminQuery(getDashboardMetrics);
  useEffect(() => {
    const interval = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 30000);
    return () => clearInterval(interval);
  }, [refresh]);
  const pending = stats?.metrics.pendingTasks,
    breakdown = pending?.breakdown;
  const queues = [
    {
      title: "Empresas por aprobar",
      description: "Revisa sus datos antes de habilitar su acceso.",
      value: breakdown?.companies,
      href: "/dashboard/empresas",
      icon: Building2,
    },
    {
      title: "Vacantes por revisar",
      description: "Evalúa las ofertas y sus cambios pendientes.",
      value: breakdown?.jobs,
      href: "/dashboard/vacantes",
      icon: BriefcaseBusiness,
    },
    {
      title: "Egresados por autorizar",
      description: "Valida las solicitudes de acceso al programa.",
      value: breakdown?.alumni,
      href: "/dashboard/usuarios",
      icon: Users,
    },
  ];
  return (
    <div className="grid gap-7">
      <section className="admin-home-hero">
        <div className="relative z-10 max-w-2xl">
          <div className="admin-eyebrow">
            <ClipboardCheck className="size-4" />
            TU ESPACIO DE GESTIÓN
          </div>
          <h1>
            Cada revisión abre
            <br className="hidden sm:block" /> una oportunidad.
          </h1>
          <p>
            Conecta el talento UAM con nuevas experiencias. Aquí tienes lo que
            requiere tu atención.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link href="/dashboard/vacantes">
                Revisar vacantes
                <ArrowUpRight data-icon="inline-end" />
              </Link>
            </Button>
            <Button
              variant="outline"
              disabled={loading}
              onClick={() => void refresh()}
            >
              <RefreshCw
                data-icon="inline-start"
                className={loading ? "animate-spin" : ""}
              />
              Actualizar
            </Button>
          </div>
        </div>
        <div className="admin-hero-summary">
          <div className="admin-hero-orbit" aria-hidden="true" />
          <span className="relative text-xs font-medium">
            Revisiones pendientes
          </span>
          <strong className="relative block text-6xl font-semibold tracking-tight">
            {pending ? number(pending.value) : "—"}
          </strong>
          <span className="relative text-xs leading-relaxed">
            {pending?.value === 0
              ? "No hay decisiones pendientes en estas bandejas."
              : "Empresas, vacantes y solicitudes de egresados."}
          </span>
        </div>
      </section>
      <AttentionQueue />
      {error && <AdminError message={error} onRetry={() => void refresh()} />}
      <section aria-labelledby="pending-title">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 id="pending-title" className="admin-section-title">
            Prioridades de hoy
          </h2>
          <span className="text-xs text-muted-foreground">
            Decisiones que permiten avanzar
          </span>
        </div>
        {loading && !stats ? (
          <AdminLoading rows={3} />
        ) : (
          <div className="grid gap-4 xl:grid-cols-3">
            {queues.map(({ title, description, value, href, icon: Icon }) => (
              <Link href={href} className="admin-queue-card" key={href}>
                <div className="flex items-start justify-between gap-3">
                  <span className="admin-icon-tile">
                    <Icon />
                  </span>
                  <span className="text-3xl font-semibold">
                    {value === undefined ? "—" : number(value)}
                  </span>
                </div>
                <h3>{title}</h3>
                <p>{description}</p>
                <span className="mt-4 flex items-center justify-between text-xs font-semibold text-primary">
                  Abrir bandeja
                  <ArrowUpRight className="size-4" />
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>
      {stats && (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            <AdminMetric
              title="Empresas aprobadas"
              value={stats.metrics.activeCompanies.value}
              description="Organizaciones habilitadas en la plataforma."
              icon={Building2}
            />
            <AdminMetric
              title="Vacantes activas"
              value={stats.metrics.publishedJobs.value}
              description="Ofertas publicadas que permanecen abiertas."
              icon={BriefcaseBusiness}
            />
            <AdminMetric
              title="Participantes seleccionados"
              value={
                stats.metrics.selectedParticipants?.value ??
                stats.metrics.placementRate?.value ??
                0
              }
              description="Personas seleccionadas por las empresas en la plataforma."
              icon={CheckCircle2}
            />
          </div>
          <div className="grid items-start gap-5 xl:grid-cols-[1.25fr_1fr]">
            <WeeklyActivity data={stats.weeklyChartData} />
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between gap-3">
                  <CardTitle>Actividad reciente</CardTitle>
                  <History className="size-5 text-primary" />
                </div>
                <CardDescription>
                  Las últimas decisiones registradas.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {!stats.recentActivity.length ? (
                  <AdminEmpty
                    title="Sin actividad reciente"
                    description="Aquí aparecerán las revisiones y decisiones de tu equipo."
                  />
                ) : (
                  <ol className="grid gap-4">
                    {stats.recentActivity.slice(0, 5).map((item, i) => (
                      <li key={item.id}>
                        <div className="flex gap-3">
                          <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold">
                              {eventLabel(item.eventType ?? item.actionType)}
                            </p>
                            <p className="mt-1 text-xs text-muted-foreground">
                              {sourceLabel(item.entityName)} ·{" "}
                              {readableText(
                                item.user?.adminProfile?.firstName ||
                                  item.user?.email ||
                                  "Equipo UAM",
                              )}
                            </p>
                            <time className="mt-1 block text-xs text-muted-foreground">
                              {dateTime(item.createdAt)}
                            </time>
                          </div>
                        </div>
                        {i < Math.min(stats.recentActivity.length, 5) - 1 && (
                          <Separator className="mt-4" />
                        )}
                      </li>
                    ))}
                  </ol>
                )}
              </CardContent>
              <CardFooter>
                <Button asChild variant="link">
                  <Link href="/dashboard/actividad">
                    Ver toda la actividad
                    <ArrowRight data-icon="inline-end" />
                  </Link>
                </Button>
              </CardFooter>
            </Card>
          </div>
        </>
      )}
      <Link href="/dashboard/reportes" className="admin-report-link">
        <span className="admin-icon-tile">
          <ChartNoAxesCombined />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">Una mirada más completa</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Consulta indicadores por período y descarga reportes en Excel o PDF.
          </p>
        </div>
        <ArrowUpRight className="size-5 shrink-0 text-primary" />
      </Link>
    </div>
  );
}
