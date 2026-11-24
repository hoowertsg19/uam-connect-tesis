"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Briefcase,
  Building2,
  CheckCircle2,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
  UserCheck,
} from "lucide-react";

import { InstitutionalFooter } from "@/components/layout/institutional-footer";
import { PageContainer } from "@/components/layout/page-container";
import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { BrandLogo } from "@/components/shared/brand-logo";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ApiError } from "@/lib/api";
import type {
  AuthPortalTrack,
  CompanyDashboardSummary,
  CompanyProfileSummary,
  StudentProfileSummary,
} from "@/types/api";

import {
  fetchCompanyDashboardSummary,
  fetchCompanyProfileSummary,
  fetchStudentProfileSummary,
  resolveLoginPathForTrack,
  resolveRoleLabel,
} from "../api/auth-api";
import { useSession } from "../context/session-provider";

export interface ProvisionalSessionViewProps {
  portal: AuthPortalTrack;
}

interface ResourceLoadState {
  settledKey: string | null;
  error: string | null;
  studentProfile: StudentProfileSummary | null;
  companyProfile: CompanyProfileSummary | null;
  companyDashboard: CompanyDashboardSummary | null;
}

const INITIAL_RESOURCE_STATE: ResourceLoadState = {
  settledKey: null,
  error: null,
  studentProfile: null,
  companyProfile: null,
  companyDashboard: null,
};

/**
 * Vista temporal de comprobación de ruta protegida para M02-A.
 * No reemplaza los dashboards definitivos; únicamente verifica y presenta
 * datos reales devueltos por `backend_api` para la pestaña y el rol activos.
 */
export function ProvisionalSessionView({ portal }: ProvisionalSessionViewProps) {
  const router = useRouter();
  const { user, signOut, isSigningOut, refreshSession } = useSession();

  const [resourceState, setResourceState] = React.useState<ResourceLoadState>(
    INITIAL_RESOURCE_STATE,
  );
  const [reloadNonce, setReloadNonce] = React.useState(0);
  const [isRefreshingSession, setIsRefreshingSession] = React.useState(false);

  const userId = user?.id ?? null;
  const activeKey = userId ? `${portal}:${userId}:${reloadNonce}` : null;

  React.useEffect(() => {
    if (!userId || !activeKey) {
      return;
    }

    const controller = new AbortController();
    let cancelled = false;

    const loadAuthorizedData = async () => {
      try {
        if (portal === "participant") {
          const studentProfile = await fetchStudentProfileSummary(
            controller.signal,
          );
          if (cancelled || controller.signal.aborted) return;
          setResourceState({
            settledKey: activeKey,
            error: null,
            studentProfile,
            companyProfile: null,
            companyDashboard: null,
          });
          return;
        }

        const [companyProfile, companyDashboard] = await Promise.all([
          fetchCompanyProfileSummary(controller.signal),
          fetchCompanyDashboardSummary(controller.signal),
        ]);
        if (cancelled || controller.signal.aborted) return;
        setResourceState({
          settledKey: activeKey,
          error: null,
          studentProfile: null,
          companyProfile,
          companyDashboard,
        });
      } catch (error) {
        if (cancelled || controller.signal.aborted) return;
        if (error instanceof ApiError && error.isAborted) return;

        // Ante 401/403 críticos de sesión, SessionProvider maneja el cierre por `onUnauthorized`
        // o en refreshSession; aquí limpiamos datos y mostramos error seguro.
        const message =
          error instanceof Error
            ? error.message
            : "No se pudieron cargar los datos autorizados del servidor.";
        setResourceState({
          settledKey: activeKey,
          error: message,
          studentProfile: null,
          companyProfile: null,
          companyDashboard: null,
        });
      }
    };

    void loadAuthorizedData();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [activeKey, portal, userId]);

  const isResourceLoading = Boolean(
    activeKey && resourceState.settledKey !== activeKey,
  );
  const visibleError =
    !isResourceLoading && resourceState.settledKey === activeKey
      ? resourceState.error
      : null;
  const visibleStudentProfile =
    !isResourceLoading && resourceState.settledKey === activeKey
      ? resourceState.studentProfile
      : null;
  const visibleCompanyProfile =
    !isResourceLoading && resourceState.settledKey === activeKey
      ? resourceState.companyProfile
      : null;
  const visibleCompanyDashboard =
    !isResourceLoading && resourceState.settledKey === activeKey
      ? resourceState.companyDashboard
      : null;

  const handleSignOut = async () => {
    setResourceState(INITIAL_RESOURCE_STATE);
    await signOut("logged_out");
    router.replace(`${resolveLoginPathForTrack(portal)}?reason=logged_out`);
  };

  const handleVerifySession = async () => {
    setIsRefreshingSession(true);
    try {
      await refreshSession();
      setReloadNonce((n) => n + 1);
    } finally {
      setIsRefreshingSession(false);
    }
  };

  if (!user) return null;

  const displayName =
    portal === "company"
      ? visibleCompanyProfile?.companyName ||
        visibleCompanyDashboard?.companyName ||
        user.email
      : visibleStudentProfile
        ? `${visibleStudentProfile.firstName} ${visibleStudentProfile.lastName}`.trim()
        : [user.firstName, user.lastName].filter(Boolean).join(" ") ||
          user.email;

  return (
    <div className="flex min-h-dvh flex-col bg-[#F4F7F8]">
      <header className="w-full border-b-[3px] border-[#0099A8] bg-white">
        <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8 lg:py-4">
          <div className="flex items-center gap-3">
            <BrandLogo
              variant={portal === "company" ? "business" : "connect"}
              className={
                portal === "company"
                  ? "w-[142px] sm:w-[164px]"
                  : "w-[142px] sm:w-[164px]"
              }
              priority
            />
            <Badge variant="brand" className="hidden sm:inline-flex">
              M02-A Provisional
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={isRefreshingSession}
              onClick={() => void handleVerifySession()}
            >
              <RefreshCw className="size-3.5" aria-hidden="true" />
              Revalidar sesión
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={isSigningOut}
              onClick={() => void handleSignOut()}
            >
              <LogOut className="size-3.5" aria-hidden="true" />
              Cerrar sesión
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1 py-8 sm:py-10">
        <PageContainer size="default" className="space-y-6">
          <Alert variant="info">
            <div className="space-y-1">
              <p className="font-semibold text-[#073F4B]">
                Vista provisional de comprobación de sesión protegida (M02-A)
              </p>
              <p className="text-xs leading-relaxed text-[#073F4B] sm:text-sm">
                Esta pantalla temporal verifica en tiempo real la autenticación,
                el control de acceso por rol y el aislamiento por pestaña (D02). Los
                tableros completos se implementarán en fases posteriores.
              </p>
            </div>
          </Alert>

          <section
            aria-labelledby="provisional-session-heading"
            className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]"
          >
            {/* Identidad verificada en GET /api/auth/me */}
            <Card className="bg-white">
              <CardHeader className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="published">
                    <ShieldCheck className="size-3.5" aria-hidden="true" />
                    Sesión activa
                  </Badge>
                  <Badge variant="brand">{resolveRoleLabel(user.role)}</Badge>
                </div>
                <CardTitle
                  id="provisional-session-heading"
                  className="text-xl text-[#14343E] sm:text-2xl"
                >
                  {displayName}
                </CardTitle>
                <CardDescription>
                  Identidad verificada en el backend mediante{" "}
                  <code className="rounded bg-[#E7F6F6] px-1.5 py-0.5 text-xs text-[#007A87]">
                    GET /api/auth/me
                  </code>
                  .
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4 text-sm">
                <dl className="grid grid-cols-1 gap-3 rounded-[12px] border border-[#D8E3E6] bg-[#FBFDFD] p-4 sm:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
                  <div>
                    <dt className="text-xs font-medium text-[#566D77]">Correo</dt>
                    <dd className="mt-0.5 font-medium break-words text-[#142E38]">
                      {user.email}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-[#566D77]">
                      Rol autorizado
                    </dt>
                    <dd className="mt-0.5 font-semibold text-[#007985]">
                      {user.role}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-[#566D77]">
                      Estado de aprobación
                    </dt>
                    <dd className="mt-0.5 font-medium text-[#142E38]">
                      {user.approvalStatus}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-[#566D77]">
                      ID de usuario
                    </dt>
                    <dd className="mt-0.5 font-mono text-xs break-all text-[#566D77]">
                      {user.id}
                    </dd>
                  </div>
                </dl>

                <div className="flex items-start gap-2.5 rounded-[12px] border border-[#BAE6E8] bg-[#E7F6F6] p-3.5 text-xs leading-relaxed text-[#073F4B]">
                  <Lock className="mt-0.5 size-4 shrink-0 text-[#007985]" aria-hidden="true" />
                  <span>
                    Esta sesión vive únicamente en esta pestaña. Al cerrar sesión o
                    revocarla en el servidor, otras pestañas conservan su propio
                    estado sin interferencia.
                  </span>
                </div>
              </CardContent>
            </Card>

            {/* Recurso real autorizado por rol */}
            <Card className="bg-white">
              <CardHeader className="space-y-2">
                <div className="flex items-center gap-2 text-[#007985]">
                  {portal === "company" ? (
                    <Building2 className="size-5" aria-hidden="true" />
                  ) : (
                    <UserCheck className="size-5" aria-hidden="true" />
                  )}
                  <span className="text-xs font-semibold tracking-[0.06em] uppercase">
                    Recurso autorizado del rol
                  </span>
                </div>
                <CardTitle className="text-xl text-[#14343E]">
                  {portal === "company"
                    ? "Resumen empresarial real"
                    : "Perfil académico real"}
                </CardTitle>
                <CardDescription>
                  {portal === "company"
                    ? "Datos consultados en GET /api/company/profile y GET /api/company/dashboard."
                    : "Datos consultados directamente en GET /api/profile/student."}
                </CardDescription>
              </CardHeader>

              <CardContent>
                {isResourceLoading && (
                  <LoadingState
                    title="Consultando recurso autorizado..."
                    rows={2}
                  />
                )}

                {!isResourceLoading && visibleError && (
                  <ErrorState
                    title="No se pudo obtener el recurso protegido"
                    description={visibleError}
                    onRetry={() => setReloadNonce((n) => n + 1)}
                  />
                )}

                {!isResourceLoading &&
                  !visibleError &&
                  portal === "participant" &&
                  visibleStudentProfile && (
                    <div className="space-y-4">
                      <dl className="grid grid-cols-1 gap-4 rounded-[12px] border border-[#D8E3E6] bg-[#FBFDFD] p-4 sm:grid-cols-2">
                        <div>
                          <dt className="text-xs text-[#566D77]">Nombre completo</dt>
                          <dd className="mt-0.5 font-semibold text-[#142E38]">
                            {visibleStudentProfile.firstName}{" "}
                            {visibleStudentProfile.lastName}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-[#566D77]">CIF institucional</dt>
                          <dd className="mt-0.5 font-mono text-sm font-medium text-[#142E38]">
                            {visibleStudentProfile.cif}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-[#566D77]">Carrera</dt>
                          <dd className="mt-0.5 font-medium text-[#142E38]">
                            {visibleStudentProfile.major}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-[#566D77]">
                            Estado para postular
                          </dt>
                          <dd className="mt-0.5 inline-flex items-center gap-1.5 font-medium text-[#17694A]">
                            <CheckCircle2 className="size-4" aria-hidden="true" />
                            {user.canApply ? "Habilitado" : "Restringido"}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  )}

                {!isResourceLoading &&
                  !visibleError &&
                  portal === "company" &&
                  visibleCompanyProfile &&
                  visibleCompanyDashboard && (
                    <div className="space-y-4">
                      <dl className="grid grid-cols-1 gap-4 rounded-[12px] border border-[#D8E3E6] bg-[#FBFDFD] p-4 sm:grid-cols-2">
                        <div>
                          <dt className="text-xs text-[#566D77]">Empresa</dt>
                          <dd className="mt-0.5 font-semibold text-[#142E38]">
                            {visibleCompanyProfile.companyName}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-[#566D77]">Sector</dt>
                          <dd className="mt-0.5 font-medium text-[#142E38]">
                            {visibleCompanyProfile.sector}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-[#566D77]">Contacto</dt>
                          <dd className="mt-0.5 font-medium text-[#142E38]">
                            {visibleCompanyProfile.contactName}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-[#566D77]">Ubicación</dt>
                          <dd className="mt-0.5 font-medium text-[#142E38]">
                            {visibleCompanyProfile.location}
                          </dd>
                        </div>
                      </dl>

                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <div className="rounded-[12px] border border-[#D8E3E6] bg-white p-3">
                          <p className="text-xs text-[#566D77]">Vacantes activas</p>
                          <p className="mt-1 flex items-center gap-1.5 text-xl font-bold text-[#007985]">
                            <Briefcase className="size-4" aria-hidden="true" />
                            {visibleCompanyDashboard.stats.activeJobs}
                          </p>
                        </div>
                        <div className="rounded-[12px] border border-[#D8E3E6] bg-white p-3">
                          <p className="text-xs text-[#566D77]">Borradores</p>
                          <p className="mt-1 text-xl font-bold text-[#142E38]">
                            {visibleCompanyDashboard.stats.draftJobs}
                          </p>
                        </div>
                        <div className="rounded-[12px] border border-[#D8E3E6] bg-white p-3">
                          <p className="text-xs text-[#566D77]">Nuevos</p>
                          <p className="mt-1 text-xl font-bold text-[#142E38]">
                            {visibleCompanyDashboard.stats.newCandidates}
                          </p>
                        </div>
                        <div className="rounded-[12px] border border-[#D8E3E6] bg-white p-3">
                          <p className="text-xs text-[#566D77]">En revisión</p>
                          <p className="mt-1 text-xl font-bold text-[#142E38]">
                            {visibleCompanyDashboard.stats.reviewing}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
              </CardContent>
            </Card>
          </section>
        </PageContainer>
      </main>

      <InstitutionalFooter />
    </div>
  );
}
