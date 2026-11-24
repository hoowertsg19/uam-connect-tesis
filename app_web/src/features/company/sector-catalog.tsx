"use client";

import { useCallback, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { useApiRequest } from "@/hooks/use-api-request";
import { apiClient } from "@/lib/api";

type Sector = { id: string; label: string; scope: "company" | "vacancy" };
type Catalog = { version: number; sectors: Sector[] };

async function readCatalog(signal: AbortSignal) {
  const catalog = await apiClient.get<Catalog>("/auth/register/company/sectors", { auth: "none", signal });
  if (!Number.isInteger(catalog?.version) || !Array.isArray(catalog.sectors) || !catalog.sectors.length ||
      catalog.sectors.some((item) => !item || typeof item.label !== "string" || !item.label.trim() ||
        (item.scope !== "company" && item.scope !== "vacancy"))) {
    throw new Error("El catálogo de sectores no tiene el formato esperado.");
  }
  return catalog;
}

export function useCompanySectors(scope: Sector["scope"] = "company") {
  const { data, error, execute } = useApiRequest<Catalog>();
  const reload = useCallback(() => void execute(readCatalog), [execute]);
  useEffect(reload, [reload]);

  const labels = data?.sectors.filter((item) => scope === "vacancy" || item.scope === "company")
    .map((item) => item.label) ?? [];

  return {
    ready: !!data,
    error: !!error,
    reload,
    options: (current = "") => current && !labels.includes(current) ? [current, ...labels] : labels,
  };
}

export function SectorCatalogStatus({ catalog }: { catalog: ReturnType<typeof useCompanySectors> }) {
  if (catalog.error) return <div className="flex flex-wrap items-center gap-2">
    <span role="alert" className="text-sm text-destructive">No se pudo cargar el catálogo de sectores.</span>
    <Button type="button" variant="outline" size="sm" onClick={catalog.reload}>Reintentar sectores</Button>
  </div>;
  if (!catalog.ready) return <p role="status" className="text-sm text-uam-muted">Cargando sectores…</p>;
  return null;
}
