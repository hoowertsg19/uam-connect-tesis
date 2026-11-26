"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { Building2, Trash2, Upload } from "lucide-react";

import { CompanyLayout } from "@/components/layout/company-layout";
import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { Badge } from "@/components/ui/badge";
import { SectorCatalogStatus, useCompanySectors } from "@/features/company/sector-catalog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  NICARAGUA_DEPARTMENTS,
} from "@/features/auth/utils/validation";
import { normalizeApiError } from "@/lib/api";
import type { CompanyProfileDetail } from "@/types/company";

import {
  COMPANY_ALLOWED_IMAGE_TYPES,
  COMPANY_LOGO_MAX_BYTES,
  deleteCompanyLogo,
  getCompanyProfile,
  updateCompanyProfile,
  uploadCompanyLogo,
} from "./company-api";
import { CompanyIdentityChanges } from "./identity-changes";
import { resolveMediaSrc } from "./media-src";
import { companyProfileDraft, companyProfilePatch, type CompanyProfileDraft } from "./profile-draft";
import { AcademicLevelField, CorporatePhoneFields, RecruiterJobTitleField, isCompanyPhone, isPhoneExtension, isRecruiterJobTitle } from "./contact-fields";
import { useCompanySessionGuard } from "./session-guard";

export function CompanyProfilePage() {
  const guard = useCompanySessionGuard();
  const [profile, setProfile] = useState<CompanyProfileDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const catalog = useCompanySectors();
  const [draft, setDraft] = useState(() => companyProfileDraft());
  const { sector, phone, recruiterAcademicLevel, recruiterJobTitle, corporatePhone, phoneExtension, location, officeAddress, description, website } = draft;
  const [editing, setEditing] = useState(false);
  const [customSector, setCustomSector] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const phoneField = useRef<HTMLInputElement>(null);

  function updateField(field: keyof CompanyProfileDraft, value: string) {
    setDraft((previous) => ({ ...previous, [field]: value }));
  }

  function finishEditing() {
    setEditing(false);
    setConflict(false);
    setCustomSector(false);
    requestAnimationFrame(() => editButton.current?.focus());
  }

  // Logo states
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoFeedback, setLogoFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [confirmLogoDelete, setConfirmLogoDelete] = useState(false);

  const loadAll = useCallback(
    async (signal: AbortSignal) => {
      const snapshot = guard.capture();
      if (!snapshot) return;
      setLoading(true);
      setLoadError(null);
      try {
        const prof = await getCompanyProfile(signal);
        if (!guard.isActive(snapshot) || signal.aborted) return;
        setProfile(prof);
        setDraft(companyProfileDraft(prof));
        setEditing(false);
        setConflict(false);
        setCustomSector(false);
        setProfileFeedback(null);
      } catch (cause) {
        if (!guard.isActive(snapshot) || signal.aborted) return;
        const normalized = normalizeApiError(cause);
        if (!normalized.isAborted) setLoadError(normalized.message);
      } finally {
        if (guard.isActive(snapshot) && !signal.aborted) setLoading(false);
      }
    },
    [guard],
  );

  useEffect(() => {
    const controller = new AbortController();
    const task = Promise.resolve().then(() => {
      if (!controller.signal.aborted) void loadAll(controller.signal);
    });
    void task;
    return () => controller.abort();
  }, [loadAll, reloadTick]);

  const handleSaveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!profile || !editing || conflict || savingProfile) return;
    setProfileFeedback(null);
    const patch = companyProfilePatch(companyProfileDraft(profile), draft);
    if ((patch.corporatePhone !== undefined && !isCompanyPhone(corporatePhone)) ||
      !isPhoneExtension(phoneExtension) || (phoneExtension.trim() && !corporatePhone.trim())) {
      setProfileFeedback({ kind: "err", text: "Ingresa un teléfono corporativo válido y, si corresponde, una extensión de 1 a 10 dígitos." });
      return;
    }
    if (patch.recruiterAcademicLevel === "") {
      setProfileFeedback({ kind: "err", text: "Selecciona un nivel académico." });
      return;
    }
    if (patch.recruiterJobTitle !== undefined && !isRecruiterJobTitle(recruiterJobTitle)) {
      setProfileFeedback({ kind: "err", text: "Ingresa un cargo del reclutador de 2 a 100 caracteres." });
      return;
    }
    if (!Object.keys(patch).length) {
      finishEditing();
      return;
    }

    const request = guard.beginRequest();
    if (!request) return;
    const { snapshot, signal, finish } = request;
    setSavingProfile(true);
    try {
      const updated = await updateCompanyProfile(patch, profile.revision, signal);
      if (!guard.isActive(snapshot)) return;
      setProfile((prev) => (prev ? { ...prev, ...updated } : prev));
      setDraft(companyProfileDraft(updated));
      finishEditing();
      setProfileFeedback({ kind: "ok", text: "Perfil empresarial actualizado correctamente." });
    } catch (cause) {
      if (!guard.isActive(snapshot)) return;
      const error = normalizeApiError(cause);
      setConflict(error.code === "COMPANY_PROFILE_REVISION_CONFLICT");
      setProfileFeedback({ kind: "err", text: error.message });
    } finally {
      finish();
      if (guard.isActive(snapshot)) setSavingProfile(false);
    }
  };

  const handleLogoSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setLogoFeedback(null);

    if (!COMPANY_ALLOWED_IMAGE_TYPES.has(file.type)) {
      setLogoFeedback({ kind: "err", text: "Selecciona una imagen en formato JPG o PNG." });
      return;
    }
    if (file.size > COMPANY_LOGO_MAX_BYTES) {
      setLogoFeedback({ kind: "err", text: "El logotipo no puede superar los 2 MiB." });
      return;
    }

    const request = guard.beginRequest();
    if (!request) return;
    const { snapshot, signal, finish } = request;
    setLogoBusy(true);
    try {
      const res = await uploadCompanyLogo(file, signal);
      if (!guard.isActive(snapshot)) return;
      setProfile((prev) =>
        prev ? { ...prev, profilePictureUrl: res.profilePictureUrl } : prev,
      );
      setLogoFeedback({ kind: "ok", text: "Logotipo empresarial actualizado." });
    } catch (cause) {
      if (!guard.isActive(snapshot)) return;
      setLogoFeedback({ kind: "err", text: normalizeApiError(cause).message });
    } finally {
      finish();
      if (guard.isActive(snapshot)) setLogoBusy(false);
    }
  };

  const handleDeleteLogo = async () => {
    const request = guard.beginRequest();
    if (!request) return;
    const { snapshot, signal, finish } = request;
    setLogoBusy(true);
    setLogoFeedback(null);
    try {
      await deleteCompanyLogo(signal);
      if (!guard.isActive(snapshot)) return;
      setProfile((prev) => (prev ? { ...prev, profilePictureUrl: null } : prev));
      setConfirmLogoDelete(false);
      setLogoFeedback({ kind: "ok", text: "Logotipo retirado correctamente." });
    } catch (cause) {
      if (!guard.isActive(snapshot)) return;
      setLogoFeedback({ kind: "err", text: normalizeApiError(cause).message });
    } finally {
      finish();
      if (guard.isActive(snapshot)) setLogoBusy(false);
    }
  };

  const allSectors = catalog.options(sector);

  const allLocations = NICARAGUA_DEPARTMENTS.includes(
    location as (typeof NICARAGUA_DEPARTMENTS)[number],
  )
    ? [...NICARAGUA_DEPARTMENTS]
    : [location, ...NICARAGUA_DEPARTMENTS];

  const logoSrc = resolveMediaSrc(profile?.profilePictureUrl);

  return (
    <CompanyLayout activeItem="profile" section="Perfil empresarial">
      <div className="company-workspace">
        <header className="grid gap-1">
          <p className="text-xs font-semibold text-primary uppercase">Espacio empresa / Perfil</p>
          <h1 className="text-2xl font-bold text-[#073F4B] sm:text-3xl">Perfil empresarial</h1>
          <p className="text-sm text-uam-muted">
            Mantén actualizada la presentación pública de tu organización, tu logotipo y galería.
          </p>
        </header>

        {loading && !profile ? (
          <LoadingState title="Cargando perfil empresarial..." />
        ) : loadError && !profile ? (
          <ErrorState
            title="No pudimos cargar el perfil"
            description={loadError}
            onRetry={() => setReloadTick((tick) => tick + 1)}
          />
        ) : profile ? (
          <>
            <section
              aria-label="Métricas de comunidad"
              className="grid grid-cols-1 gap-3 sm:grid-cols-3"
            >
              {[
                { label: "Seguidores UAM", value: profile.metrics?.followers ?? 0 },
                { label: "Vacantes publicadas", value: profile.metrics?.publishedVacancies ?? 0 },
                { label: "Vacantes activas", value: profile.metrics?.activeVacancies ?? 0 },
              ].map((metric) => (
                <div key={metric.label} className="company-panel grid gap-1">
                  <p className="text-xs font-medium text-uam-muted">{metric.label}</p>
                  <p className="text-2xl font-bold text-[#073F4B] tabular-nums">{metric.value}</p>
                </div>
              ))}
            </section>

            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
              <section className="company-panel grid content-start gap-4" aria-labelledby="logo-heading">
                <div className="flex items-center justify-between gap-2">
                  <h2 id="logo-heading" className="text-base font-bold text-[#073F4B]">
                    Identidad visual
                  </h2>
                  <Badge variant={profile.approvalStatus === "APPROVED" ? "published" : "pending"}>
                    {profile.approvalStatus === "APPROVED" ? "Aprobada" : "En revisión"}
                  </Badge>
                </div>

                <div className="flex flex-col items-center gap-3 rounded-2xl border border-[#DCE9EB] bg-[#F4F7F8] p-5 text-center">
                  {logoSrc ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={logoSrc}
                      alt={`Logotipo de ${profile.companyName}`}
                      className="size-28 rounded-2xl border border-[#DCE9EB] bg-white object-cover"
                    />
                  ) : (
                    <div className="grid size-28 place-items-center rounded-2xl border border-[#DCE9EB] bg-white text-primary">
                      <Building2 className="size-10" aria-hidden="true" />
                    </div>
                  )}
                  <div className="grid gap-0.5 text-xs text-uam-muted">
                    <strong className="text-sm text-[#142E38]">{profile.companyName}</strong>
                    <span>RUC / NIF: {profile.nif}</span>
                    <span>Contacto: {profile.contactName}</span>
                    <span className="wrap-anywhere">{profile.email}</span>
                  </div>
                </div>

                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/jpeg,image/png"
                  aria-label="Seleccionar logotipo empresarial"
                  className="sr-only"
                  onChange={(event) => void handleLogoSelected(event)}
                />

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    loading={logoBusy}
                    onClick={() => logoInputRef.current?.click()}
                  >
                    <Upload className="size-4" aria-hidden="true" />
                    {logoSrc ? "Cambiar logo" : "Subir logo"}
                  </Button>
                  {logoSrc && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={logoBusy}
                      onClick={() => setConfirmLogoDelete(true)}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                      Retirar logo
                    </Button>
                  )}
                </div>
                <p className="text-xs text-uam-muted">
                  Formato JPG o PNG cuadrado, tamaño máximo 2 MiB.
                </p>

                {logoFeedback && (
                  <p
                    role={logoFeedback.kind === "err" ? "alert" : "status"}
                    aria-live="polite"
                    className={
                      logoFeedback.kind === "err"
                        ? "text-xs font-medium text-destructive"
                        : "text-xs font-medium text-uam-success"
                    }
                  >
                    {logoFeedback.text}
                  </p>
                )}
              </section>

              <section className="company-panel grid gap-4" aria-labelledby="profile-form-heading">
                <h2 id="profile-form-heading" className="text-base font-bold text-[#073F4B]">
                  Perfil de la empresa
                </h2>

                {loadError && <p role="alert" className="text-sm text-destructive">{loadError}</p>}
                <p id="company-identity-policy" className="text-sm text-uam-muted">
                  La razón social, el RUC/NIF, el responsable registrado y el correo de la cuenta requieren revisión administrativa.
                </p>
                {!editing && <Button asChild variant="outline" className="justify-self-start"><button
                  ref={editButton} type="button" disabled={loading || !Number.isInteger(profile.revision)} onClick={() => {
                    setProfileFeedback(null);
                    setEditing(true);
                    requestAnimationFrame(() => phoneField.current?.focus());
                  }}>Editar perfil</button></Button>}

                <form onSubmit={(event) => void handleSaveProfile(event)} noValidate className="grid gap-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="grid gap-1.5">
                      <Label htmlFor="company-name">Razón social</Label>
                      <Input id="company-name" value={profile.companyName} readOnly aria-describedby="company-identity-policy" />
                    </div>
                    <div className="grid gap-1.5">
                      <Label htmlFor="company-sector">Sector</Label>
                      {customSector ? <Input id="company-sector" value={sector} maxLength={80}
                        disabled={!editing || savingProfile || conflict} onChange={(event) => updateField("sector", event.target.value)} /> : <select
                        id="company-sector"
                        className="company-select"
                        value={sector}
                        onChange={(e) => updateField("sector", e.target.value)}
                        disabled={!editing || savingProfile || conflict || !catalog.ready}
                      >
                        <option value="">Selecciona un sector</option>
                        {allSectors.map((item) => (
                          <option key={item} value={item}>
                            {item}
                          </option>
                        ))}
                      </select>}
                      {editing && <div className="grid justify-items-start gap-2">
                        <SectorCatalogStatus catalog={catalog} />
                        <Button type="button" variant="outline" size="sm" disabled={savingProfile || conflict}
                          onClick={() => setCustomSector((value) => !value)}>
                          {customSector ? "Elegir del catálogo" : "Escribir otro sector"}
                        </Button>
                      </div>}
                    </div>
                  </div>

                  <fieldset className="grid min-w-0 gap-4 sm:grid-cols-2">
                    <legend className="mb-2 font-bold text-[#073F4B]">Información del reclutador</legend>
                    <div className="grid gap-1.5">
                      <Label htmlFor="company-phone">Teléfono personal del reclutador</Label>
                      <Input
                        id="company-phone"
                        ref={phoneField}
                        type="tel"
                        maxLength={20}
                        value={phone}
                        onChange={(e) => updateField("phone", e.target.value)}
                        disabled={!editing || savingProfile || conflict}
                        required
                      />
                    </div>
                    <AcademicLevelField id="profile-academic-level" value={recruiterAcademicLevel}
                      onChange={value => updateField("recruiterAcademicLevel", value)} disabled={!editing || savingProfile || conflict} />
                    <RecruiterJobTitleField id="profile-recruiter-title" value={recruiterJobTitle}
                      onChange={value => updateField("recruiterJobTitle", value)} disabled={!editing || savingProfile || conflict} />
                  </fieldset>
                  <fieldset className="grid min-w-0 gap-4 sm:grid-cols-2">
                    <legend className="mb-2 font-bold text-[#073F4B]">Información de la empresa</legend>
                    <CorporatePhoneFields id="profile-corporate-phone" phone={corporatePhone} extension={phoneExtension}
                      onPhoneChange={value => updateField("corporatePhone", value)}
                      onExtensionChange={value => updateField("phoneExtension", value)} disabled={!editing || savingProfile || conflict} />
                    <div className="grid gap-1.5">
                      <Label htmlFor="company-location">Departamento</Label>
                      <select
                        id="company-location"
                        className="company-select"
                        value={location}
                        onChange={(e) => updateField("location", e.target.value)}
                        disabled={!editing || savingProfile || conflict}
                      >
                        {allLocations.map((dept) => (
                          <option key={dept} value={dept}>
                            {dept}
                          </option>
                        ))}
                      </select>
                    </div>
                  </fieldset>

                  <div className="grid gap-1.5">
                    <Label htmlFor="company-address">Dirección de oficina</Label>
                    <Input
                      id="company-address"
                      value={officeAddress}
                      onChange={(e) => updateField("officeAddress", e.target.value)}
                      disabled={!editing || savingProfile || conflict}
                    />
                  </div>

                  <div className="grid gap-1.5">
                    <Label htmlFor="company-website">Sitio web (opcional)</Label>
                    <Input id="company-website" type="url" maxLength={2048} value={website}
                      onChange={(event) => updateField("website", event.target.value)}
                      disabled={!editing || savingProfile || conflict} />
                  </div>

                  <div className="grid gap-1.5">
                    <Label htmlFor="company-description">Descripción pública</Label>
                    <textarea
                      id="company-description"
                      rows={4}
                      maxLength={1000}
                      className="company-textarea"
                      value={description}
                      onChange={(e) => updateField("description", e.target.value)}
                      disabled={!editing || savingProfile || conflict}
                    />
                    <p className="text-xs text-uam-muted">{description.length} / 1000 caracteres</p>
                  </div>

                  {profileFeedback && (
                    <p
                      role={profileFeedback.kind === "err" ? "alert" : "status"}
                      aria-live="polite"
                      className={
                        profileFeedback.kind === "err"
                          ? "text-sm font-medium text-destructive"
                          : "text-sm font-medium text-uam-success"
                      }
                    >
                      {profileFeedback.text}
                    </p>
                  )}

                  {editing && <div className="flex flex-wrap justify-end gap-2">
                    {conflict && <Button type="button" variant="outline" disabled={loading}
                      onClick={() => setReloadTick((tick) => tick + 1)}>Recargar perfil vigente</Button>}
                    <Button type="button" variant="outline" disabled={savingProfile || loading} onClick={() => {
                      setDraft(companyProfileDraft(profile));
                      setProfileFeedback(null);
                      finishEditing();
                    }}>Cancelar cambios</Button>
                    <Button type="submit" loading={savingProfile} disabled={conflict || loading}>Guardar cambios del perfil</Button>
                  </div>}
                </form>
              </section>
            </div>

            <CompanyIdentityChanges profile={profile} reloadProfile={() => setReloadTick((tick) => tick + 1)} />

            <section id="galeria" className="company-panel grid gap-3" aria-labelledby="gallery-heading">
              <h2 id="gallery-heading" className="text-lg font-bold text-[#073F4B]">Galería pública empresarial</h2>
              <p className="text-sm text-uam-muted">Administra las fotografías que aparecen en el perfil de tu empresa.</p>
              <Button asChild variant="outline" className="justify-self-start">
                <Link href="/company-gallery">Gestionar galería</Link>
              </Button>
            </section>
          </>
        ) : null}
      </div>

      <Dialog open={confirmLogoDelete} onOpenChange={setConfirmLogoDelete}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Retirar logotipo empresarial?</DialogTitle>
            <DialogDescription>
              Tu empresa dejará de mostrar este logotipo en el perfil público y vacantes hasta que
              subas uno nuevo.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmLogoDelete(false)}
              disabled={logoBusy}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              loading={logoBusy}
              onClick={() => void handleDeleteLogo()}
            >
              Confirmar retiro
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </CompanyLayout>
  );
}
