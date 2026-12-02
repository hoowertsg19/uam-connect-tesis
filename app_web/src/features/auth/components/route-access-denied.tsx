"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, ShieldAlert } from "lucide-react";

import { InstitutionalFooter } from "@/components/layout/institutional-footer";
import { PageContainer } from "@/components/layout/page-container";
import { PublicHeader } from "@/components/layout/public-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import {
  resolveDashboardPathForRole,
  resolveRoleLabel,
} from "../api/auth-api";
import { useSession } from "../context/session-provider";

export interface RouteAccessDeniedProps {
  requiredArea?: "participant" | "company";
}

const subscribeLocation = (onStoreChange: () => void) => {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("popstate", onStoreChange);
  return () => window.removeEventListener("popstate", onStoreChange);
};

function readRequiredAreaFromLocation(): "participant" | "company" | undefined {
  if (typeof window === "undefined") return undefined;
  const raw = new URLSearchParams(window.location.search).get("required");
  if (raw === "participant" || raw === "company") {
    return raw;
  }
  return undefined;
}

export function RouteAccessDenied({ requiredArea }: RouteAccessDeniedProps) {
  const { status, user, signOut, isSigningOut } = useSession();

  const urlRequiredFromQuery = React.useSyncExternalStore(
    subscribeLocation,
    readRequiredAreaFromLocation,
    () => undefined,
  );
  const urlRequired = requiredArea ?? urlRequiredFromQuery;

  const authorizedDashboard =
    status === "authenticated" && user
      ? resolveDashboardPathForRole(user.role)
      : null;

  const targetAreaLabel =
    urlRequired === "company"
      ? "Espacio empresarial"
      : urlRequired === "participant"
        ? "Portal de participantes"
        : "ruta protegida";

  return (
    <div className={urlRequired === "participant" ? "campus-public" : "flex min-h-dvh flex-col bg-[#F4F7F8]"}>
      <PublicHeader
        activeTrack="neutral"
        showTrackLinks={false}
        showLoginButton={status !== "authenticated"}
      />

      <main className={urlRequired === "participant" ? "campus-session-status" : "flex flex-1 items-center py-10"}>
        <PageContainer size="narrow">
          <Card role="alert" className="border-[#FECACA] bg-white">
            <CardHeader className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="rejected">Acceso denegado (403)</Badge>
                <Badge variant="neutral">Control por rol activo</Badge>
              </div>
              <div className="flex items-start gap-3">
                <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-[#FDEEEE] text-[#B33232]">
                  <ShieldAlert className="size-5" aria-hidden="true" />
                </span>
                <div className="space-y-1">
                  <CardTitle className="text-xl text-[#14343E] sm:text-2xl">
                    No tienes autorización para acceder a {targetAreaLabel}
                  </CardTitle>
                  <CardDescription>
                    El guardia de rutas de esta pestaña bloqueó la vista solicitada sin
                    exponer información de otro rol.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-3 text-sm text-[#566D77]">
              {status === "authenticated" && user ? (
                <p>
                  Tu sesión actual en esta pestaña corresponde al rol{" "}
                  <strong className="font-semibold text-[#142E38]">
                    {resolveRoleLabel(user.role)}
                  </strong>{" "}
                  ({user.email}), que no cuenta con permisos para entrar a este módulo.
                </p>
              ) : (
                <p>
                  Inicia sesión con una cuenta autorizada para ingresar a este
                  espacio.
                </p>
              )}
            </CardContent>

            <CardFooter className="flex flex-wrap gap-3">
              {authorizedDashboard && (
                <Button asChild variant="primary">
                  <Link href={authorizedDashboard}>
                    <ArrowLeft className="size-4" aria-hidden="true" />
                    Volver a mi espacio autorizado
                  </Link>
                </Button>
              )}
              <Button asChild variant="secondary">
                <Link href="/role-selection">Ir a selección de rol</Link>
              </Button>
              {status === "authenticated" && (
                <Button
                  type="button"
                  variant="outline"
                  loading={isSigningOut}
                  onClick={() => void signOut("logged_out")}
                >
                  Cerrar sesión de esta pestaña
                </Button>
              )}
            </CardFooter>
          </Card>
        </PageContainer>
      </main>

      <InstitutionalFooter />
    </div>
  );
}
