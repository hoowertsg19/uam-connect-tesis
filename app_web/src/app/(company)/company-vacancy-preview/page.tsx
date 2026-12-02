import { redirect } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { CompanyPageHeader } from "@/components/layout/company-workspace";
import { isResourceId } from "@/lib/legacy-navigation";

export default async function LegacyCompanyVacancyPreview({ searchParams }: {
  searchParams: Promise<{ jobId?: string | string[] }>;
}) {
  const { jobId } = await searchParams;
  if (typeof jobId === "string" && isResourceId(jobId)) {
    redirect(`/company-vacancies/${encodeURIComponent(jobId)}/preview`);
  }
  return (
    <div className="company-workspace">
      <CompanyPageHeader section="vacancies" title="Vista previa no disponible"
        description="Abre una vacante guardada o continúa en el formulario donde la estabas preparando." />
      <Button asChild variant="secondary" className="justify-self-start">
        <Link href="/company-vacancies">Volver a vacantes</Link>
      </Button>
    </div>
  );
}
