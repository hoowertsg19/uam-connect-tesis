"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { InstitutionalFooter } from "@/components/layout/institutional-footer";
import { PageContainer } from "@/components/layout/page-container";
import { PublicHeader } from "@/components/layout/public-header";
import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { Button } from "@/components/ui/button";
import type { AuthPortalTrack, Role } from "@/types/api";

import { resolveLoginPathForTrack } from "../api/auth-api";
import { useSession } from "../context/session-provider";
import { CompanyOperationGate } from "@/features/company/operation-gate";
import { RouteAccessDenied } from "./route-access-denied";

export interface ProtectedRouteGuardProps {
  allowedRoles: readonly Role[];
  loginTrack: AuthPortalTrack;
  children: React.ReactNode;
}

/**
 * Guardia cliente para rutas privadas sobre sesiones D02 aisladas por pestaña.
 * Nunca renderiza contenido protegido durante la restauración, ante expiración,
 * ante revocación ni cuando el rol activo no pertenece al destino solicitado.
 */
export function ProtectedRouteGuard({
  allowedRoles,
  loginTrack,
  children,
}: ProtectedRouteGuardProps) {
  const router = useRouter();
  const {
    status,
    sessionEpoch,
    user,
    terminationReason,
    restoreError,
    refreshSession,
    signOut,
  } = useSession();

  const loginPath = resolveLoginPathForTrack(loginTrack);
  const redirectTarget = terminationReason
    ? `${loginPath}?reason=${encodeURIComponent(terminationReason)}`
    : loginPath;

  const isRoleAuthorized = Boolean(user && allowedRoles.includes(user.role));

  React.useEffect(() => {
    if (status === "restoring") return;

    if (status === "unauthenticated" && !restoreError) {
      router.replace(redirectTarget);
      return;
    }

    if (status === "authenticated" && user && !isRoleAuthorized) {
      router.replace(`/route-denied?required=${encodeURIComponent(loginTrack)}`);
    }
  }, [
    isRoleAuthorized,
    loginTrack,
    redirectTarget,
    restoreError,
    router,
    status,
    user,
  ]);

  if (status === "restoring") {
    return (
      <div className="flex min-h-dvh flex-col bg-[#F4F7F8]">
        <PublicHeader
          activeTrack={loginTrack}
          showTrackLinks={false}
          showLoginButton={false}
        />
        <main className="flex flex-1 items-center py-10">
          <PageContainer size="narrow">
            <LoadingState
              variant="spinner"
              title="Verificando sesión de la pestaña..."
              description="Validando vigencia y permisos autorizados contra UAM Connect sin exponer sesiones previas."
            />
          </PageContainer>
        </main>
        <InstitutionalFooter />
      </div>
    );
  }

  if (status === "unauthenticated" && restoreError) {
    return (
      <div className="flex min-h-dvh flex-col bg-[#F4F7F8]">
        <PublicHeader
          activeTrack={loginTrack}
          showTrackLinks={false}
          showLoginButton={false}
        />
        <main className="flex flex-1 items-center py-10">
          <PageContainer size="narrow" className="space-y-4">
            <ErrorState
              title="No se pudo verificar tu sesión"
              description={restoreError}
              retryLabel="Reintentar verificación"
              onRetry={() => void refreshSession()}
            />
            <div className="flex flex-wrap gap-3">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  void signOut("logged_out").then(() => {
                    router.replace(loginPath);
                  });
                }}
              >
                Ir al inicio de sesión
              </Button>
            </div>
          </PageContainer>
        </main>
        <InstitutionalFooter />
      </div>
    );
  }

  if (status === "unauthenticated") {
    return (
      <div className="flex min-h-dvh flex-col bg-[#F4F7F8]">
        <PublicHeader
          activeTrack={loginTrack}
          showTrackLinks={false}
          showLoginButton={false}
        />
        <main className="flex flex-1 items-center py-10">
          <PageContainer size="narrow" className="space-y-4">
            <LoadingState
              variant="spinner"
              title="Sesión requerida"
              description="Redirigiendo al acceso correspondiente de esta pestaña..."
            />
            <div className="flex justify-center">
              <Button asChild variant="secondary" size="sm">
                <Link href={redirectTarget}>Continuar al inicio de sesión</Link>
              </Button>
            </div>
          </PageContainer>
        </main>
        <InstitutionalFooter />
      </div>
    );
  }

  if (!isRoleAuthorized) {
    return <RouteAccessDenied requiredArea={loginTrack} />;
  }

  const scope = loginTrack === "company" ? user?.id + ":" + sessionEpoch : undefined;
  if (loginTrack === "company" && user?.role === "COMPANY") {
    return <CompanyOperationGate key={scope}>{children}</CompanyOperationGate>;
  }
  return <React.Fragment key={scope}>{children}</React.Fragment>;
}
