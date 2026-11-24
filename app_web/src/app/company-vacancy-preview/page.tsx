import { redirect } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ProtectedRouteGuard } from "@/features/auth/components/protected-route-guard";
import { CompanyLayout } from "@/components/layout/company-layout";
import { isResourceId } from "@/lib/legacy-navigation";

export default async function LegacyCompanyVacancyPreview({ searchParams }: {
  searchParams: Promise<{ jobId?: string | string[] }>;
}) {
  const { jobId } = await searchParams;
  if (typeof jobId === "string" && isResourceId(jobId)) {
    redirect(`/company-vacancies/${encodeURIComponent(jobId)}/preview`);
  }
  return (
    <ProtectedRouteGuard allowedRoles={["COMPANY"]} loginTrack="company">
      <CompanyLayout activeItem="vacancies" section="Vista previa">
        <div className="company-workspace">
          <h1 className="text-2xl font-bold">Vista previa no disponible</h1>
          <p>Abre una vacante guardada o continúa en el formulario donde la estabas preparando.</p>
          <Button asChild variant="secondary" className="justify-self-start">
            <Link href="/company-vacancies">Volver a vacantes</Link>
          </Button>
        </div>
      </CompanyLayout>
    </ProtectedRouteGuard>
  );
}
