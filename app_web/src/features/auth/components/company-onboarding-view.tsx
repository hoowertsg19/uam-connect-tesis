"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Building2, CheckCircle2, RefreshCw } from "lucide-react";

import { InstitutionalFooter } from "@/components/layout/institutional-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { SectorCatalogStatus, useCompanySectors } from "@/features/company/sector-catalog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fetchCompanyProfileSummary } from "@/features/auth/api/auth-api";
import { updateCompanyProfile } from "@/features/company/company-api";
import { companyProfileDraft, companyProfilePatch, type CompanyProfileDraft } from "@/features/company/profile-draft";
import { normalizeApiError } from "@/lib/api";
import type { CompanyProfileSummary } from "@/types/api";
import {
  NICARAGUA_DEPARTMENTS,
  mapRegistrationApiErrorMessage,
} from "@/features/auth/utils/validation";

const ONBOARDING_PILLARS = [
  "Perfil verificado ante estudiantes y egresados UAM",
  "Información de contacto y ubicación actualizada",
  "Descripción clara de cultura organizacional",
  "Listo para publicar oportunidades tras aprobación",
] as const;

export function CompanyOnboardingView() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [profile, setProfile] = useState<CompanyProfileSummary | null>(null);
  const catalog = useCompanySectors();
  const [draft, setDraft] = useState(() => companyProfileDraft());
  const { sector, phone, location, officeAddress, description, website } = draft;
  const [conflict, setConflict] = useState(false);
  const saveRequest = useRef<AbortController | null>(null);
  useEffect(() => () => saveRequest.current?.abort(), []);

  const edit = (field: keyof CompanyProfileDraft, value: string) =>
    setDraft((previous) => ({ ...previous, [field]: value }));

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedOk, setSavedOk] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchCompanyProfileSummary(controller.signal)
      .then((profile) => {
        if (controller.signal.aborted) return;
        setProfile(profile);
        setDraft(companyProfileDraft(profile));
        setConflict(false);
        setSaveError(null);
        setLoadError(null);
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setLoadError(
          mapRegistrationApiErrorMessage(
            error,
            "No fue posible cargar los datos actuales de tu empresa.",
          ),
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [reloadTick]);

  const handleRetryLoad = () => {
    setLoading(true);
    setLoadError(null);
    setReloadTick((tick) => tick + 1);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!profile || conflict || saving) return;
    setSaveError(null);
    setSavedOk(false);
    const patch = companyProfilePatch(companyProfileDraft(profile), draft);
    if (!Object.keys(patch).length) {
      router.push("/company-dashboard");
      return;
    }

    const request = new AbortController();
    saveRequest.current = request;
    setSaving(true);
    try {
      await updateCompanyProfile(patch, profile.revision, request.signal);
      if (request.signal.aborted) return;
      setSavedOk(true);
      router.push("/company-dashboard");
    } catch (error) {
      if (request.signal.aborted) return;
      const failure = normalizeApiError(error);
      setConflict(failure.code === "COMPANY_PROFILE_REVISION_CONFLICT");
      setSaveError(failure.message);
    } finally {
      if (!request.signal.aborted) setSaving(false);
    }
  };

  const allSectors = catalog.options(sector);

  const allLocations = NICARAGUA_DEPARTMENTS.includes(
    location as (typeof NICARAGUA_DEPARTMENTS)[number],
  )
    ? [...NICARAGUA_DEPARTMENTS]
    : [location, ...NICARAGUA_DEPARTMENTS];

  return (
    <div className="flex min-h-dvh flex-col bg-[#F4F7F8] text-[#142E38]">
      <PublicHeader
        activeTrack="company"
        backHref="/company-welcome"
        backLabel="Volver a bienvenida"
        showTrackLinks={false}
        showLoginButton={false}
      />

      <main
        id="main-content"
        className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 lg:px-8"
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <aside className="min-w-0 rounded-3xl bg-gradient-to-br from-[#0A2530] via-[#073F4B] to-[#007985] p-6 text-white sm:p-8 lg:col-span-4">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
              <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
              Onboarding empresarial
            </div>
            <h2 className="mt-4 text-xl font-bold leading-snug">
              Prepara tu perfil institucional
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#E7F6F6]">
              Esta información será visible para estudiantes y egresados UAM en
              las oportunidades publicadas por tu organización.
            </p>
            <ul className="mt-6 space-y-2.5 text-xs text-[#E7F6F6]">
              {ONBOARDING_PILLARS.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#A8ECEF]"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1 wrap-break-word">{item}</span>
                </li>
              ))}
            </ul>
          </aside>

          <section className="min-w-0 rounded-3xl border border-[#D8E3E6] bg-white p-6 shadow-sm sm:p-8 lg:col-span-8">
            <header className="border-b border-[#D8E3E6] pb-4">
              <h1 className="text-xl font-bold tracking-tight text-[#073F4B] wrap-break-word sm:text-2xl">
                Presentación organizacional
              </h1>
              <p className="mt-1 text-sm text-[#566D77]">
                Revisa o actualiza los datos principales de tu empresa antes de
                entrar al panel.
              </p>
            </header>

            {loading ? (
              <p className="py-8 text-sm text-[#566D77]" aria-busy="true">
                Cargando perfil actual de tu organización...
              </p>
            ) : loadError ? (
              <div
                role="alert"
                className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#B33232]/25 bg-[#FDEEEE] p-4 text-sm text-[#B33232]"
              >
                <span className="min-w-0 flex-1 wrap-break-word">{loadError}</span>
                <Button type="button" variant="outline" onClick={handleRetryLoad}>
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  Reintentar
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
                {savedOk ? (
                  <div
                    role="status"
                    className="flex items-start gap-2.5 rounded-2xl border border-[#17694A]/25 bg-[#E9F5EE] p-3.5 text-sm text-[#17694A]"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 flex-1 wrap-break-word">Perfil empresarial guardado correctamente.</span>
                  </div>
                ) : null}

                {saveError ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-2xl border border-[#B33232]/25 bg-[#FDEEEE] p-3.5 text-sm text-[#B33232]"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 flex-1 wrap-break-word">{saveError}</span>
                  </div>
                ) : null}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="onboard-company-name"
                      className="block text-sm font-semibold text-[#142E38]"
                    >
                      Razón social
                    </label>
                    <Input
                      id="onboard-company-name"
                      value={profile?.companyName ?? ""}
                      aria-describedby="onboard-identity-policy"
                      readOnly
                    />
                    <p id="onboard-identity-policy" className="text-xs text-uam-muted">La razón social verificada requiere revisión administrativa.</p>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="onboard-company-sector"
                      className="block text-sm font-semibold text-[#142E38]"
                    >
                      Sector
                    </label>
                    <select
                      id="onboard-company-sector"
                      value={sector}
                      onChange={(event) => edit("sector", event.target.value)}
                      disabled={saving || !catalog.ready}
                      className="h-11 w-full rounded-xl border border-[#D8E3E6] bg-white px-3.5 text-sm text-[#142E38] focus:border-[#0099A8] focus:outline-none focus:ring-2 focus:ring-[#0099A8]/25"
                    >
                      <option value="">Selecciona un sector</option>
                      {allSectors.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                    <SectorCatalogStatus catalog={catalog} />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="onboard-company-phone"
                      className="block text-sm font-semibold text-[#142E38]"
                    >
                      Teléfono de contacto
                    </label>
                    <Input
                      id="onboard-company-phone"
                      value={phone}
                      onChange={(event) => edit("phone", event.target.value)}
                      disabled={saving}
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="onboard-company-location"
                      className="block text-sm font-semibold text-[#142E38]"
                    >
                      Departamento
                    </label>
                    <select
                      id="onboard-company-location"
                      value={location}
                      onChange={(event) => edit("location", event.target.value)}
                      disabled={saving}
                      className="h-11 w-full rounded-xl border border-[#D8E3E6] bg-white px-3.5 text-sm text-[#142E38] focus:border-[#0099A8] focus:outline-none focus:ring-2 focus:ring-[#0099A8]/25"
                    >
                      {allLocations.filter(Boolean).map((dept) => (
                        <option key={dept} value={dept}>
                          {dept}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="onboard-company-address"
                    className="block text-sm font-semibold text-[#142E38]"
                  >
                    Dirección de oficina
                  </label>
                  <Input
                    id="onboard-company-address"
                    value={officeAddress}
                    onChange={(event) => edit("officeAddress", event.target.value)}
                    disabled={saving}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="onboard-company-description"
                    className="block text-sm font-semibold text-[#142E38]"
                  >
                    Presentación de la empresa
                  </label>
                  <textarea
                    id="onboard-company-description"
                    rows={4}
                    value={description}
                    onChange={(event) => edit("description", event.target.value)}
                    disabled={saving}
                    className="w-full rounded-xl border border-[#D8E3E6] bg-white p-3.5 text-sm text-[#142E38] focus:border-[#0099A8] focus:outline-none focus:ring-2 focus:ring-[#0099A8]/25"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="onboard-website" className="block text-sm font-semibold text-[#142E38]">
                    Sitio web (opcional)
                  </label>
                  <Input id="onboard-website" type="url" value={website} maxLength={2048}
                    disabled={saving || conflict} onChange={(event) => edit("website", event.target.value)} />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#D8E3E6] pt-4">
                  <Link
                    href="/company-dashboard"
                    className="text-xs font-semibold text-[#566D77] underline underline-offset-4 hover:text-[#073F4B]"
                  >
                    Ir al panel sin editar
                  </Link>
                  {conflict && <Button type="button" variant="outline" onClick={handleRetryLoad}>Recargar perfil vigente</Button>}
                  <Button type="submit" size="lg" loading={saving} disabled={conflict || !Number.isInteger(profile?.revision)}>
                    Guardar y continuar al panel
                  </Button>
                </div>
              </form>
            )}
          </section>
        </div>
      </main>

      <InstitutionalFooter />
    </div>
  );
}
