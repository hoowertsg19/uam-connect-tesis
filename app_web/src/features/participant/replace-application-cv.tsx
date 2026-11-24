"use client";

import { useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useApiRequest } from "@/hooks/use-api-request";
import { normalizeApiError } from "@/lib/api";
import { tabSessionStore } from "@/lib/auth/tab-session-store";
import { getApplications, getProfileCvDocument, isUncertainApplicationError, replaceApplicationCv, type CvSource, type ParticipantApplication } from "./applications-api";
import { selectedCv } from "./application-cv";
import { fileRules } from "./student-profile-api";

export function ReplaceApplicationCv({ application, refreshHistory, onUpdate, focusStatus }: {
  application: ParticipantApplication;
  refreshHistory: () => Promise<unknown>;
  onUpdate: (application: Pick<ParticipantApplication, "status" | "withdrawnAt" | "hasCv">) => void;
  focusStatus: () => void;
}) {
  const request = useApiRequest<true>();
  const busy = useRef(false);
  const [open, setOpen] = useState(false);
  const [checkRequired, setCheckRequired] = useState(false);
  const [notice, setNotice] = useState("");
  const available = application.status === "PENDING";
  const done = Boolean(notice);

  async function run(action: "profile" | "reconcile" | HTMLFormElement) {
    if (busy.current || !available || (action === "reconcile" ? !checkRequired : checkRequired)) return;
    const token = tabSessionStore.read();
    if (!token) return;
    busy.current = true;
    try {
      await request.execute(async (signal) => {
        const active = () => !signal.aborted && token === tabSessionStore.read();
        if (action !== "reconcile") {
          let source: CvSource;
          if (action === "profile") {
            const { currentCvDocumentId } = await getProfileCvDocument(signal);
            if (!active()) return true;
            if (!currentCvDocumentId) throw new Error("Tu perfil todavía no tiene un CV guardado.");
            source = { documentId: currentCvDocumentId };
          } else {
            source = { file: await selectedCv(new FormData(action).get("cv")) };
          }
          if (!active()) return true;
          try {
            const updated = await replaceApplicationCv(application.id, source, signal);
            if (!active()) return true;
            onUpdate(updated);
            await refreshHistory();
            if (active()) setNotice("El CV de tu postulación se actualizó.");
          } catch (cause) {
            if (!active()) return true;
            const error = normalizeApiError(cause);
            if (isUncertainApplicationError(error) || error.status === 409 || error.status === 404) {
              setCheckRequired(true);
            }
            throw error;
          }
          return true;
        }

        const rows = await getApplications(signal);
        if (!active()) return true;
        const current = rows.find(({ id }) => id === application.id);
        if (current) onUpdate(current);
        const history = await refreshHistory();
        if (active() && current && !history) throw new Error("No se pudo consultar el historial. Vuelve a comprobarlo antes de reemplazar el CV.");
        if (active()) setNotice(current
          ? "Consulta el historial para confirmar qué documento quedó registrado."
          : "Esta postulación ya no está disponible para tu cuenta.");
        return true;
      });
    } finally {
      busy.current = false;
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(event.currentTarget);
  }

  return <Dialog open={open} onOpenChange={(value) => {
    if (busy.current) return;
    if (value) {
      request.reset();
      setNotice("");
      if (done) setCheckRequired(false);
    }
    setOpen(value);
  }}>
    {available && <DialogTrigger asChild>
      <Button variant="secondary" size="sm" className="justify-self-start sm:whitespace-normal">Reemplazar CV</Button>
    </DialogTrigger>}
    <DialogContent className="max-h-[calc(100dvh-1rem)] gap-4 overflow-y-auto wrap-anywhere"
      showCloseButton={!request.loading} onCloseAutoFocus={(event) => {
        if (!available) { event.preventDefault(); focusStatus(); }
      }}>
      <DialogHeader>
        <DialogTitle>Reemplazar CV autorizado</DialogTitle>
        <DialogDescription>La empresa verá el nuevo documento mientras la postulación siga enviada. El historial conserva los documentos vinculados.</DialogDescription>
      </DialogHeader>
      {!done && !checkRequired && <form className="grid min-w-0 gap-3" onSubmit={submit} noValidate>
        <label className="grid min-w-0 gap-1 text-sm">
          Archivo de CV (PDF, DOCX, JPG, JPEG o PNG, hasta {fileRules.cv.max} MB)
          <Input name="cv" type="file" accept={fileRules.cv.accept} disabled={request.loading} className="min-w-0 file:max-w-full" />
        </label>
        <Button type="submit" loading={request.loading} className="justify-self-start">Confirmar reemplazo</Button>
        <Button type="button" variant="secondary" disabled={request.loading} className="justify-self-start sm:whitespace-normal"
          onClick={() => void run("profile")}>Usar el CV actual de mi perfil</Button>
      </form>}
      {!done && checkRequired && <Button variant="secondary" loading={request.loading} className="justify-self-start"
        onClick={() => void run("reconcile")}>Comprobar historial</Button>}
      {request.error && <p role="alert" className="text-sm text-destructive">{request.error.message}</p>}
      {notice && <p role="status" className="text-sm text-uam-muted">{notice}</p>}
      <DialogClose asChild>
        <Button variant="secondary" disabled={request.loading} className="justify-self-start">{done || checkRequired ? "Cerrar" : "Cancelar"}</Button>
      </DialogClose>
    </DialogContent>
  </Dialog>;
}
