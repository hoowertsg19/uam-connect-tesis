import * as React from "react";
import Link from "next/link";
import { ArrowLeft, CalendarClock } from "lucide-react";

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

export interface M02bPendingViewProps {
  activeTrack?: "neutral" | "participant" | "company";
  badgeLabel: string;
  routeLabel: string;
  title: string;
  description: string;
  backHref: string;
  backLabel: string;
}

/**
 * Destino informativo limpio para rutas cuyo flujo transaccional corresponde a M02-B
 * (registro, solicitud empresarial, recuperación de contraseña), sin simular formularios.
 */
export function M02bPendingView({
  activeTrack = "neutral",
  badgeLabel,
  routeLabel,
  title,
  description,
  backHref,
  backLabel,
}: M02bPendingViewProps) {
  return (
    <div className="flex min-h-dvh flex-col bg-[#F4F7F8]">
      <PublicHeader
        activeTrack={activeTrack}
        backHref={backHref}
        backLabel="Volver"
      />

      <main className="flex flex-1 items-center py-10">
        <PageContainer size="narrow">
          <Card className="border-[#D8E3E6] bg-white">
            <CardHeader className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="brand">{badgeLabel}</Badge>
                <Badge variant="neutral">Ruta preparada · M02-B</Badge>
              </div>
              <CardTitle className="text-2xl text-[#14343E]">{title}</CardTitle>
              <CardDescription>
                La ruta{" "}
                <code className="rounded bg-[#E7F6F6] px-1.5 py-0.5 text-xs text-[#007A87]">
                  {routeLabel}
                </code>{" "}
                quedó enlazada desde el flujo de acceso sin simular procesos que aún no
                se conectan en M02-A.
              </CardDescription>
            </CardHeader>

            <CardContent className="text-sm leading-relaxed text-[#566D77]">
              <div className="flex items-start gap-2.5 rounded-[12px] border border-[#D8E3E6] bg-[#FBFDFD] p-3.5">
                <CalendarClock
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-[#007985]"
                />
                <p>{description}</p>
              </div>
            </CardContent>

            <CardFooter className="flex flex-wrap gap-3">
              <Button asChild variant="secondary">
                <Link href={backHref}>
                  <ArrowLeft className="size-4" aria-hidden="true" />
                  {backLabel}
                </Link>
              </Button>
              <Button asChild variant="ghost">
                <Link href="/role-selection">Ir a selección de rol</Link>
              </Button>
            </CardFooter>
          </Card>
        </PageContainer>
      </main>

      <InstitutionalFooter />
    </div>
  );
}
