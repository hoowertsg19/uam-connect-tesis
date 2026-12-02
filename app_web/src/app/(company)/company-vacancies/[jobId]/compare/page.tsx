import type { Metadata } from "next";
import { CompanyJobApplicantsView } from "@/features/company/applicants-views";
import { MAX_COMPARED_CANDIDATES } from "@/features/company/candidate-profile";
import { parseComparisonIds } from "@/lib/legacy-navigation";

export const metadata: Metadata = { title: "Comparación de candidatos" };

export default async function CompanyCompareRoute({
  params,
  searchParams,
}: {
  params: Promise<{ jobId: string }>;
  searchParams: Promise<{ ids?: string | string[] }>;
}) {
  const [{ jobId }, { ids }] = await Promise.all([params, searchParams]);
  const initialIds = parseComparisonIds(ids, MAX_COMPARED_CANDIDATES);
  return <CompanyJobApplicantsView key={JSON.stringify([jobId, ...initialIds])} jobId={jobId} initialIds={initialIds} comparisonRoute />;
}
