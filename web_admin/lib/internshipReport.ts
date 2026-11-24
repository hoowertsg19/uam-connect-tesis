export type InternshipFilters = {
  startDate?: string;
  endDate?: string;
  companyProfileId?: string;
  programCode?: string;
  status?: string;
  outcome?: string;
  kind?: string;
};

export type InternshipScope = "period" | "current";
type Counts = Record<string, number>;
export type InternshipMetric = { key: string; label: string; definition: string };
export type InternshipBreakdown = {
  key: string | null;
  label: string;
  period: Counts;
  current?: Counts;
};
export type InternshipReport = {
  generatedAt: string;
  timezone: string;
  filters: Record<keyof InternshipFilters, string | null>;
  appliedFilters: { label: string; value: string | null }[];
  notes: Record<InternshipScope | "people" | "historical", string>;
  metrics: Record<InternshipScope, InternshipMetric[]>;
  totals: Record<InternshipScope, Counts>;
  breakdown: Record<"byCareer" | "byCompany" | "byMonth", InternshipBreakdown[]>;
  filterOptions: Record<Exclude<keyof InternshipFilters, "startDate" | "endDate">, { value: string; label: string }[]>;
};
