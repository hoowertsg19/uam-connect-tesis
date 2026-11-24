"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Download, FileText, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useApiRequest } from "@/hooks/use-api-request";
import { ApiError, apiClient } from "@/lib/api";
import { cvFormatLabel } from "@/lib/cv-file";
import { publicImageUrl } from "./company-profile-api";
import { downloadCv, fileRules, removeCv, uploadCv, uploadPhoto, validateProfileFile, type StudentProfile } from "./student-profile-api";

export function ProfilePhoto({ url, onPhoto }: { url: string | null; onPhoto: (url: string) => void }) {
  const privatePath = url && /^\/api\/profile\/photos\/[a-zA-Z0-9_-]+\/(?:(?:legacy-)?[1-9]\d{0,15}|r2-[a-f0-9-]{36})$/.test(url) ? url : null;
  const [photo, setPhoto] = useState<{ path: string; src: string | null }>();
  useEffect(() => {
    if (!privatePath) return;
    const controller = new AbortController();
    let source: string | undefined;
    void apiClient.getPrivateJpeg(privatePath.slice("/api".length), controller.signal).then((blob) => {
      if (controller.signal.aborted) return;
      source = URL.createObjectURL(blob);
      setPhoto({ path: privatePath, src: source });
    }).catch(() => {
      if (!controller.signal.aborted) setPhoto({ path: privatePath, src: null });
    });
    return () => {
      controller.abort();
      if (source) URL.revokeObjectURL(source);
    };
  }, [privatePath]);
  const source = privatePath ? (photo?.path === privatePath ? photo.src : null) : publicImageUrl(url);
  return <div className="grid min-w-0 justify-items-center gap-2 rounded-xl border bg-secondary/40 p-3">
    {source ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={source} alt="Foto de perfil" referrerPolicy="no-referrer" className="size-20 max-w-full rounded-full object-cover" />
    ) : <UserRound className="size-10 text-primary" aria-hidden="true" />}
    {privatePath && photo?.path === privatePath && !source && <p role="status" className="text-xs text-uam-muted">Foto no disponible.</p>}
    <ProfileUpload kind="photo" replace={Boolean(url)} onUploaded={onPhoto} />
  </div>;
}

export function PrivateCv({ profile, onCv }: { profile: StudentProfile; onCv: (profile: StudentProfile) => void }) {
  const { hasCv, cvDocument } = profile;
  const download = useApiRequest<true>();
  const removal = useApiRequest<StudentProfile>();
  const pending = useRef(false);
  const [notice, setNotice] = useState("");
  const [preview, setPreview] = useState<{ source: string; documentId?: string } | null>(null);
  const name = cvDocument?.originalName;
  const format = cvFormatLabel(cvDocument?.mimeType);
  const date = cvDocument?.createdAt ? new Date(cvDocument.createdAt) : null;
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview.source);
  }, [preview]);

  async function saveFile(showPreview = false) {
    if (pending.current) return;
    pending.current = true;
    try {
      await download.execute(async (signal) => {
        const file = await downloadCv(signal);
        if (signal.aborted) return true;
        if (showPreview && (file.type === "image/png" || file.type === "image/jpeg")) {
          setPreview({ source: URL.createObjectURL(file), documentId: cvDocument?.id });
          return true;
        }
        const url = URL.createObjectURL(file);
        const link = document.createElement("a");
        link.href = url;
        link.download = file.name;
        document.body.append(link);
        try {
          link.click();
        } finally {
          link.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
        return true;
      });
    } finally {
      pending.current = false;
    }
  }

  async function unlinkFile() {
    const result = await removal.execute(removeCv);
    if (result) {
      setPreview(null);
      onCv(result);
      setNotice("CV eliminado del perfil.");
    }
  }

  return <section aria-labelledby="private-cv" id="cv" className="grid gap-3">
    <h2 className="flex items-center gap-2 text-lg font-semibold" id="private-cv"><FileText className="size-5 shrink-0" aria-hidden="true" /> Tu CV es privado</h2>
    <p className="wrap-anywhere text-sm text-uam-muted">{hasCv ? name || "CV disponible" : "Aún no tienes un CV cargado."}</p>
    {cvDocument && <p className="text-sm text-uam-muted">
      {[format, cvDocument.byteSize > 0 ? new Intl.NumberFormat("es-NI", { style: "unit", unit: "kilobyte", maximumFractionDigits: 1 }).format(cvDocument.byteSize / 1000) : null,
        date && !Number.isNaN(+date) ? date.toLocaleDateString("es-NI") : null].filter(Boolean).join(" · ")}
    </p>}
    {preview && preview.documentId === cvDocument?.id && hasCv && (
      <div className="grid gap-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={preview.source} alt="Vista previa de tu CV" className="max-h-96 max-w-full rounded-lg object-contain" />
        <Button type="button" variant="secondary" size="sm" className="justify-self-start" onClick={() => setPreview(null)}>Cerrar vista previa</Button>
      </div>
    )}
    <div className="flex flex-wrap gap-2">
      <ProfileUpload kind="cv" replace={hasCv} onUploaded={(_, updated) => {
        if (!updated) return;
        setPreview(null);
        onCv(updated);
        setNotice("CV guardado correctamente.");
      }} />
      {hasCv && cvDocument?.downloadAvailable !== false && <>
        <Button variant="secondary" size="sm" loading={download.loading} className="sm:whitespace-normal" onClick={() => void saveFile()}>
          <Download aria-hidden="true" /> Descargar mi CV
        </Button>
        {(format === "JPEG" || format === "PNG") && <Button variant="secondary" size="sm" disabled={download.loading}
          onClick={() => void saveFile(true)}>Ver imagen</Button>}
      </>}
      {hasCv && <Dialog>
        <DialogTrigger asChild><Button variant="outline" size="sm">Eliminar del perfil</Button></DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Eliminar el CV del perfil</DialogTitle>
            <DialogDescription>Los documentos adjuntos a postulaciones anteriores seguirán disponibles en su historial.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-2">
            <DialogClose asChild><Button variant="destructive" onClick={() => void unlinkFile()} loading={removal.loading}>Eliminar CV</Button></DialogClose>
            <DialogClose asChild><Button variant="secondary">Cancelar</Button></DialogClose>
          </div>
        </DialogContent>
      </Dialog>}
    </div>
    {notice && <p role="status" className="text-sm font-medium text-primary">{notice}</p>}
    {(download.error || removal.error) && <p role="alert" className="text-sm text-destructive">{download.error?.message || removal.error?.message}</p>}
  </section>;
}

function ProfileUpload({ kind, replace, onUploaded }: { kind: "photo" | "cv"; replace: boolean; onUploaded: (value: string, profile?: StudentProfile) => void }) {
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState(false);
  const busy = useRef(false);
  const { accept, max } = fileRules[kind];
  const label = kind === "cv" ? (replace ? "Reemplazar CV" : "Subir CV") : (replace ? "Actualizar foto" : "Añadir foto");
  return <div className="min-w-0">
    <Dialog open={open} onOpenChange={(value) => { if (!busy.current) setOpen(value); }}>
      <DialogTrigger asChild><Button variant="secondary" size="sm" className="sm:whitespace-normal">{label}</Button></DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-1.5rem)] overflow-y-auto wrap-anywhere">
        <DialogHeader>
          <DialogTitle>{kind === "cv" ? "Actualiza tu CV privado" : "Selecciona tu foto de perfil"}</DialogTitle>
          <DialogDescription>{kind === "cv" ? `PDF, DOCX, JPG, JPEG o PNG de hasta ${max} MB. Se guarda en el repositorio privado.` : `PNG o JPEG de hasta ${max} MB.`}</DialogDescription>
        </DialogHeader>
        {open && <UploadForm kind={kind} accept={accept} replace={replace} onBusyChange={(value) => { busy.current = value; }} onUploaded={(value, profile) => {
          onUploaded(value, profile);
          setNotice(true);
          setOpen(false);
        }} />}
      </DialogContent>
    </Dialog>
    {notice && kind === "photo" && <p role="status" className="mt-2 text-sm text-primary">Foto actualizada.</p>}
  </div>;
}

function UploadForm({ kind, accept, replace, onBusyChange, onUploaded }: {
  kind: "photo" | "cv"; accept: string; replace: boolean; onBusyChange: (busy: boolean) => void; onUploaded: (value: string, profile?: StudentProfile) => void;
}) {
  const errorId = useId();
  const input = useRef<HTMLInputElement>(null);
  const pending = useRef(false);
  const request = useApiRequest<{ value: string; profile?: StudentProfile }>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    onBusyChange(true);
    try {
      const result = await request.execute(async (signal) => {
        const file = input.current?.files?.[0];
        const message = file ? await validateProfileFile(file, kind) : "Selecciona un archivo.";
        if (!file || message) throw new ApiError({ kind: "http", status: 400, message: message || "Selecciona un archivo." });
        if (kind === "photo") return { value: (await uploadPhoto(file, signal)).profilePictureUrl };
        const profile = await uploadCv(file, replace, signal);
        return { value: profile.cvDocument?.originalName || file.name, profile };
      });
      if (result) onUploaded(result.value, result.profile);
      else input.current?.focus();
    } finally {
      pending.current = false;
      onBusyChange(false);
    }
  }

  return <form noValidate onSubmit={submit} className="grid min-w-0 gap-3">
    <label className="grid min-w-0 gap-1 text-sm font-medium">
      {kind === "cv" ? "Archivo de CV" : "Archivo de imagen"}
      <Input ref={input} type="file" accept={accept} required aria-invalid={Boolean(request.error)}
        aria-describedby={request.error ? errorId : undefined}
        className="min-w-0 cursor-pointer file:mr-2 file:max-w-full file:cursor-pointer file:text-primary" />
    </label>
    {request.error && <p role="alert" id={errorId} className="text-sm text-destructive">{request.error.message}</p>}
    <div className="flex flex-wrap gap-2">
      <Button type="submit" loading={request.loading} className="sm:whitespace-normal">Guardar archivo</Button>
      <DialogClose asChild><Button variant="secondary" disabled={request.loading}>Cancelar</Button></DialogClose>
    </div>
  </form>;
}
