"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, ImagePlus, Trash2 } from "lucide-react";

import { CompanyLayout } from "@/components/layout/company-layout";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { Badge } from "@/components/ui/badge";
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
import { normalizeApiError } from "@/lib/api";
import type { CompanyGalleryPhoto } from "@/types/company";

import {
  addCompanyGalleryPhoto,
  COMPANY_ALLOWED_IMAGE_TYPES,
  COMPANY_GALLERY_MAX_CAPTION,
  COMPANY_GALLERY_MAX_PHOTOS,
  COMPANY_LOGO_MAX_BYTES,
  deleteCompanyGalleryPhoto,
  getCompanyGallery,
} from "./company-api";
import { resolveMediaSrc } from "./media-src";
import { useCompanySessionGuard } from "./session-guard";

export function CompanyGalleryPage() {
  const guard = useCompanySessionGuard();
  const [photos, setPhotos] = useState<CompanyGalleryPhoto[]>([]);
  const [photoLimit, setPhotoLimit] = useState(COMPANY_GALLERY_MAX_PHOTOS);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [adding, setAdding] = useState(false);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const removeButtonRef = useRef<HTMLButtonElement>(null);
  const feedbackRef = useRef<HTMLParagraphElement>(null);

  // Gallery states
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const [galleryFile, setGalleryFile] = useState<File | null>(null);
  const [galleryCaption, setGalleryCaption] = useState("");
  const [galleryBusy, setGalleryBusy] = useState(false);
  const [galleryFeedback, setGalleryFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [photoToDelete, setPhotoToDelete] = useState<CompanyGalleryPhoto | null>(null);
  const loadPhotos = useCallback(async (signal: AbortSignal) => {
    const snapshot = guard.capture();
    if (!snapshot) return;
    setLoading(true);
    setLoadError(null);
    try {
      const gallery = await getCompanyGallery(signal);
      if (!guard.isActive(snapshot) || signal.aborted) return;
      setPhotos(gallery.photos);
      setPhotoLimit(gallery.limit);
    } catch (cause) {
      const error = normalizeApiError(cause);
      if (guard.isActive(snapshot) && !signal.aborted && !error.isAborted) setLoadError(error.message);
    } finally {
      if (guard.isActive(snapshot) && !signal.aborted) setLoading(false);
    }
  }, [guard]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) void loadPhotos(controller.signal);
    });
    return () => controller.abort();
  }, [loadPhotos, reloadTick]);

  useEffect(() => {
    if (adding) galleryInputRef.current?.focus();
  }, [adding]);

  const handleAddGalleryPhoto = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (galleryBusy) return;
    setGalleryFeedback(null);
    if (photos.length >= photoLimit) {
      setGalleryFeedback({
        kind: "err",
        text: `Tu galería admite hasta ${photoLimit} fotos. Elimina una para agregar otra.`,
      });
      return;
    }
    if (!galleryFile) {
      setGalleryFeedback({ kind: "err", text: "Selecciona una imagen JPG o PNG." });
      return;
    }
    if (!COMPANY_ALLOWED_IMAGE_TYPES.has(galleryFile.type)) {
      setGalleryFeedback({ kind: "err", text: "Solo se admiten imágenes JPG o PNG." });
      return;
    }
    if (galleryFile.size > COMPANY_LOGO_MAX_BYTES) {
      setGalleryFeedback({ kind: "err", text: "Cada imagen de la galería admite máximo 2 MiB." });
      return;
    }
    if (galleryCaption.trim().length > COMPANY_GALLERY_MAX_CAPTION) {
      setGalleryFeedback({
        kind: "err",
        text: `La descripción admite hasta ${COMPANY_GALLERY_MAX_CAPTION} caracteres.`,
      });
      return;
    }

    const request = guard.beginRequest();
    if (!request) return;
    const { snapshot, signal, finish } = request;
    setGalleryBusy(true);
    try {
      const created = await addCompanyGalleryPhoto(galleryFile, galleryCaption, signal);
      if (!guard.isActive(snapshot)) return;
      setPhotos((prev) => [...prev, created]);
      setAdding(false);
      requestAnimationFrame(() => feedbackRef.current?.focus());
      setGalleryFile(null);
      setGalleryCaption("");
      if (galleryInputRef.current) galleryInputRef.current.value = "";
      setGalleryFeedback({
        kind: "ok",
        text: "La foto se agregó a la galería pública de tu empresa.",
      });
    } catch (cause) {
      if (!guard.isActive(snapshot)) return;
      const normalized = normalizeApiError(cause);
      setGalleryFeedback({ kind: "err", text: normalized.message });
      if (normalized.status === 409) {
        try {
          const synced = await getCompanyGallery(signal);
          if (guard.isActive(snapshot)) setPhotos(synced.photos);
        } catch {
          // Conserva el error original
        }
      }
    } finally {
      finish();
      if (guard.isActive(snapshot)) setGalleryBusy(false);
    }
  };

  const handleConfirmDeletePhoto = async () => {
    if (!photoToDelete || galleryBusy) return;
    const request = guard.beginRequest();
    if (!request) return;
    const { snapshot, signal, finish } = request;
    setGalleryBusy(true);
    setGalleryFeedback(null);
    try {
      await deleteCompanyGalleryPhoto(photoToDelete.id, signal);
      if (!guard.isActive(snapshot)) return;
      setPhotos((prev) => prev.filter((item) => item.id !== photoToDelete.id));
      setPhotoToDelete(null);
      setGalleryFeedback({ kind: "ok", text: "Foto eliminada de tu galería." });
    } catch (cause) {
      if (!guard.isActive(snapshot)) return;
      const normalized = normalizeApiError(cause);
      setGalleryFeedback({ kind: "err", text: normalized.message });
      if (normalized.status === 404 || normalized.status === 409) {
        setPhotoToDelete(null);
        setReloadTick((tick) => tick + 1);
      }
    } finally {
      finish();
      if (guard.isActive(snapshot)) setGalleryBusy(false);
    }
  };
  return (
    <CompanyLayout activeItem="profile" section="Galería empresarial">
      <div className="company-workspace">
        <header className="grid gap-1">
          <h1 className="text-2xl font-bold text-[#073F4B] sm:text-3xl">Tu galería empresarial</h1>
          <p className="text-sm text-uam-muted">Administra las fotografías visibles en el perfil público de tu empresa.</p>
        </header>
        {loading ? (
          <LoadingState title="Cargando galería empresarial..." />
        ) : loadError ? (
          <ErrorState title="No pudimos cargar tu galería" description={loadError}
            onRetry={() => setReloadTick((tick) => tick + 1)} />
        ) : (
            <section className="min-w-0 grid gap-4" aria-labelledby="gallery-heading">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 id="gallery-heading" className="text-lg font-bold text-[#073F4B]">
                    Fotografías publicadas
                  </h2>
                  <p className="text-xs text-uam-muted">
                    JPG o PNG de hasta 2 MiB. Pie de foto de hasta {COMPANY_GALLERY_MAX_CAPTION} caracteres.
                  </p>
                </div>
                <Badge variant="brand">
                  {photos.length}/{photoLimit} fotos
                </Badge>
              </div>

              {galleryFeedback && !photoToDelete && (
                <p
                  ref={feedbackRef}
                  tabIndex={-1}
                  role={galleryFeedback.kind === "err" ? "alert" : "status"}
                  aria-live="polite"
                  className={
                    galleryFeedback.kind === "err"
                      ? "text-sm font-medium text-destructive"
                      : "text-sm font-medium text-uam-success"
                  }
                >
                  {galleryFeedback.text}
                </p>
              )}

              {photos.length === 0 ? (
                <EmptyState
                  title="Tu galería aún no tiene fotografías"
                  description="Comparte imágenes de tu cultura y oficinas para que estudiantes y egresados UAM conozcan tu empresa."
                />
              ) : (
                <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {photos.map((photo) => {
                    const src = resolveMediaSrc(photo.url);
                    return (
                      <li
                        key={photo.id}
                        className="flex flex-col overflow-hidden rounded-xl border border-[#DCE9EB] bg-white"
                      >
                        {src && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={src}
                            alt={photo.caption || "Fotografía de la galería empresarial"}
                            className="aspect-[4/3] w-full bg-[#F4F7F8] object-cover"
                          />
                        )}
                        <div className="flex flex-1 flex-col justify-between gap-2 p-3">
                          <p className="text-sm text-[#142E38] [overflow-wrap:anywhere]">
                            {photo.caption || "Sin descripción"}
                          </p>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={galleryBusy}
                            onClick={(event) => {
                              removeButtonRef.current = event.currentTarget;
                              setGalleryFeedback(null);
                              setPhotoToDelete(photo);
                            }}
                            aria-label={`Eliminar foto ${photo.caption || photo.id}`}
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                            Eliminar
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
              {adding ? (
              <form
                onSubmit={(event) => void handleAddGalleryPhoto(event)}
                className="company-panel grid min-w-0 gap-3 sm:grid-cols-2 sm:items-end"
              >
                <div className="grid min-w-0 gap-1.5">
                  <Label htmlFor="gallery-file">Imagen (JPG o PNG)</Label>
                  <input
                    ref={galleryInputRef}
                    id="gallery-file"
                    type="file"
                    accept="image/jpeg,image/png"
                    disabled={galleryBusy || photos.length >= photoLimit}
                    onChange={(e) => setGalleryFile(e.target.files?.[0] ?? null)}
                    className="block w-full text-xs text-uam-muted file:mr-2 file:rounded-lg file:border-0 file:bg-[#E7F6F6] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-primary"
                  />
                </div>
                <div className="grid min-w-0 gap-1.5">
                  <Label htmlFor="gallery-caption">Descripción opcional (máx. 120)</Label>
                  <Input
                    id="gallery-caption"
                    maxLength={COMPANY_GALLERY_MAX_CAPTION}
                    placeholder="Ej. Espacios colaborativos en Managua"
                    value={galleryCaption}
                    onChange={(e) => setGalleryCaption(e.target.value)}
                    disabled={galleryBusy || photos.length >= photoLimit}
                  />
                </div>
                <Button
                  type="submit"
                  loading={galleryBusy}
                  disabled={photos.length >= photoLimit}
                >
                  <ImagePlus className="size-4" aria-hidden="true" />
                  Agregar foto
                </Button>
                <Button type="button" variant="outline" disabled={galleryBusy} onClick={() => {
                  setAdding(false);
                  setGalleryFile(null);
                  setGalleryCaption("");
                  requestAnimationFrame(() => addButtonRef.current?.focus());
                }}>Cancelar carga</Button>
              </form>
              ) : (
                <Button asChild className="justify-self-start">
                  <button ref={addButtonRef} type="button" disabled={photos.length >= photoLimit}
                    onClick={() => setAdding(true)}>
                    <ImagePlus className="size-4" aria-hidden="true" />
                    Agregar imagen
                  </button>
                </Button>
              )}
            </section>
        )}
        <Button asChild variant="outline" size="sm" className="justify-self-start">
          <Link href="/company-profile#galeria">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Volver al perfil
          </Link>
        </Button>
      </div>
      <Dialog open={Boolean(photoToDelete)} onOpenChange={(open) => { if (!open && !galleryBusy) setPhotoToDelete(null); }}>
        <DialogContent onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (removeButtonRef.current?.isConnected) removeButtonRef.current.focus();
          else feedbackRef.current?.focus();
        }}>
          <DialogHeader>
            <DialogTitle>¿Eliminar fotografía de la galería?</DialogTitle>
            <DialogDescription>
              La fotografía dejará de aparecer inmediatamente en el perfil público de tu empresa.
            </DialogDescription>
          </DialogHeader>
          {galleryFeedback?.kind === "err" && <p role="alert" className="text-sm text-destructive">{galleryFeedback.text}</p>}
          <DialogFooter className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setPhotoToDelete(null)}
              disabled={galleryBusy}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              loading={galleryBusy}
              onClick={() => void handleConfirmDeletePhoto()}
            >
              Eliminar foto
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </CompanyLayout>
  );
}
