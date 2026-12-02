"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import Link from "next/link";
import { Columns2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSession } from "@/features/auth/context/session-provider";
import { JOBS_PATH } from "./job-catalog-api";

export const comparisonLimit = 2;
export interface ComparisonEntry { id: string; title: string }

export function toggleComparison(entries: ComparisonEntry[], job: ComparisonEntry) {
  if (entries.some(({ id }) => id === job.id)) return entries.filter(({ id }) => id !== job.id);
  return entries.length >= comparisonLimit ? entries : [...entries, { id: job.id, title: job.title }];
}

const Comparison = createContext<{
  entries: ComparisonEntry[];
  toggle: (job: ComparisonEntry) => void;
  clear: () => void;
} | null>(null);

export function JobComparisonProvider({ children }: { children: ReactNode }) {
  const { user } = useSession();
  return <AccountSelection key={user?.id}>{children}</AccountSelection>;
}

function AccountSelection({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<ComparisonEntry[]>([]);
  return <Comparison.Provider value={{
    entries,
    toggle: (job) => setEntries((current) => toggleComparison(current, job)),
    clear: () => setEntries([]),
  }}>{children}</Comparison.Provider>;
}

export function useJobComparison() {
  return useContext(Comparison);
}

export function comparisonHref(query = "") {
  return `${JOBS_PATH}/compare${query ? `?${query}` : ""}`;
}

export function CompareJobButton({ job }: { job: ComparisonEntry }) {
  const comparison = useJobComparison();
  if (!comparison) return null;
  const selected = comparison.entries.some(({ id }) => id === job.id);
  const full = comparison.entries.length >= comparisonLimit;
  return <Button type="button" variant="secondary" size="sm" className="sm:whitespace-normal"
    aria-label={`Comparar ${job.title}`} aria-pressed={selected} disabled={full && !selected}
    onClick={() => comparison.toggle(job)}>
    <Columns2 aria-hidden="true" />
    {selected ? "Quitar de comparación" : "Comparar"}
  </Button>;
}

export function ComparisonSelection({ query, showLink = true }: { query: string; showLink?: boolean }) {
  const comparison = useJobComparison();
  if (!comparison) return null;
  const { entries, toggle, clear } = comparison;
  return <section aria-label="Selección para comparar" className="campus-compare-selection" data-filled={entries.length > 0 ? "" : undefined}>
    <p role="status" className="text-sm font-medium">{entries.length} de {comparisonLimit} oportunidades seleccionadas</p>
    {entries.length > 0 && <>
      <ul className="flex flex-wrap gap-2">
        {entries.map((job) => <li key={job.id} className="min-w-0">
          <Button variant="secondary" size="sm" className="sm:whitespace-normal"
            aria-label={`Quitar ${job.title} de la comparación`} onClick={() => toggle(job)}>
            {job.title} <span aria-hidden="true">×</span>
          </Button>
        </li>)}
      </ul>
      <div className="flex flex-wrap gap-2">
        {showLink && entries.length === comparisonLimit && <Button asChild size="sm" className="sm:whitespace-normal">
          <Link href={comparisonHref(query)}>Comparar oportunidades</Link>
        </Button>}
        <Button variant="link" onClick={clear}>Limpiar selección</Button>
      </div>
    </>}
  </section>;
}
