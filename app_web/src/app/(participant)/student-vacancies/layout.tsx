import type { ReactNode } from "react";
import { JobComparisonProvider } from "@/features/participant/job-comparison-state";

export default function VacanciesLayout({ children }: { children: ReactNode }) {
  return <JobComparisonProvider>{children}</JobComparisonProvider>;
}
