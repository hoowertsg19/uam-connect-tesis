"use client";

import { cvFormatLabel } from "@/lib/cv-file";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, Download, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { normalizeApiError } from "@/lib/api";

import { downloadCompanyApplicationCv, type CompanyJobApplicationItem } from "./applicants-api";
import { candidateDisplayName, formatLanguages } from "./candidate-profile";
import { useCompanySessionGuard } from "./session-guard";
import { APPLICATION_STATUS_META } from "./status-labels";
import { AuthorizedGrades } from "./authorized-grades";

interface CandidateComparisonProps {
  jobId: string;
  candidates: CompanyJobApplicationItem[];
  onBack: () => void;
  onRemove: (id: string) => void;
}

const empty = "Sin información registrada";

export function CandidateComparison({ jobId, candidates, onBack, onRemove }: CandidateComparisonProps) {
  const guard = useCompanySessionGuard();
  const heading = useRef<HTMLHeadingElement>(null);
  const [downloadId, setDownloadId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ error: boolean; message: string } | null>(null);

  useEffect(() => {
    heading.current?.focus();
  }, []);

  const download = async (candidate: CompanyJobApplicationItem) => {
    const snapshot = guard.capture();
    if (!snapshot || downloadId) return;
    setDownloadId(candidate.id);
    setFeedback(null);
    try {
      await guard.downloadPrivateBlob(async (signal) => {
        const blob = await downloadCompanyApplicationCv(candidate.id, signal);
        return { blob, fileName: blob.name };
      });
      if (guard.isActive(snapshot)) {
        setFeedback({ error: false, message: `Descarga privada iniciada para ${candidateDisplayName(candidate)}.` });
      }
    } catch (cause) {
      const error = normalizeApiError(cause);
      if (!error.isAborted && guard.isActive(snapshot)) {
        setFeedback({ error: true, message: error.message });
      }
    } finally {
      if (guard.isActive(snapshot)) setDownloadId(null);
    }
  };

  const rows: Array<[string, (candidate: CompanyJobApplicationItem) => ReactNode]> = [
    ["Formación", (item) => item.user.studentProfile?.major?.trim() || empty],
    ["Año de graduación", (item) => item.user.studentProfile?.graduationYear ?? empty],
    ["Experiencia", (item) => item.user.studentProfile?.experience?.trim() || empty],
    ["Habilidades", (item) => item.user.studentProfile?.skills?.filter(Boolean).join(" · ") || empty],
    ["Idiomas", (item) => formatLanguages(item.user.studentProfile?.languages)
      .map(({ language, level }) => level ? `${language} (${level})` : language).join(" · ") || empty],
    ["Candidatura", (item) => {
      const status = APPLICATION_STATUS_META[item.status];
      return <Badge variant={status.variant}>{status.label}</Badge>;
    }],
    ["CV", (item) => item.cvDocument || item.appliedCvUrl ? (
      <Button type="button" variant="outline" size="sm" disabled={Boolean(downloadId)}
        loading={downloadId === item.id} onClick={() => void download(item)}
        aria-label={`Descargar CV de ${candidateDisplayName(item)}`}>
        <Download className="size-4" aria-hidden="true" />
        Descargar CV{cvFormatLabel(item.cvDocument?.mimeType) ? ` (${cvFormatLabel(item.cvDocument?.mimeType)})` : ""}
      </Button>
    ) : "Sin CV adjunto"],
  ];


  const actions = (candidate: CompanyJobApplicationItem) => (
    <div className="grid justify-items-start gap-2">
      <Button asChild size="sm" className="max-w-full whitespace-normal">
        <Link href={`/company-vacancies/${encodeURIComponent(jobId)}/applicants/${encodeURIComponent(candidate.id)}?${new URLSearchParams({ ids: candidates.map(({ id }) => id).join(",") })}`}
          aria-label={`Ver expediente de ${candidateDisplayName(candidate)}`}>
          Ver expediente
        </Link>
      </Button>
      <Button type="button" size="sm" variant="outline"
        aria-label={`Quitar a ${candidateDisplayName(candidate)} de la comparación`}
        onClick={() => {
          onRemove(candidate.id);
          if (candidates.length > 2) heading.current?.focus();
        }}>
        <X className="size-4" aria-hidden="true" />
        Quitar
      </Button>
    </div>
  );

  return (
    <section className="grid min-w-0 gap-4" aria-labelledby="candidate-compare-heading">
      <header className="grid gap-1">
        <h2 ref={heading} tabIndex={-1} id="candidate-compare-heading"
          className="text-xl font-bold text-[#073F4B] sm:text-2xl">
          Compara perfiles con claridad
        </h2>
        <p id="candidate-compare-description" className="text-sm text-uam-muted">
          Expedientes autorizados de la misma vacante.
        </p>
      </header>
      {candidates.some((candidate) => candidate.academicGradesEnabled) &&
        <AuthorizedGrades key={candidates.map(({ id }) => id).join(",")} jobId={jobId}
          candidates={candidates.map((candidate) => ({ id: candidate.id, name: candidateDisplayName(candidate) }))} />}
      <div role="region" aria-label="Comparación por atributos" className="company-panel grid min-w-0 gap-3 md:hidden">
        <div className="grid gap-1 px-3">
          <h3 className="text-sm font-medium text-uam-muted">Participantes</h3>
          <ul className="grid gap-1 text-sm font-semibold">
            {candidates.map((candidate) => <li key={candidate.id} className="[overflow-wrap:anywhere]">{candidateDisplayName(candidate)}</li>)}
          </ul>
        </div>
        <dl>
          {[...rows, ["Acciones", actions] as const].map(([label, render]) => (
            <div key={label} className="grid gap-2 rounded-md px-3 py-3 odd:bg-[#F0F5F5]">
              <dt className="text-sm font-medium text-uam-muted">{label}</dt>
              <dd>
                <ul className="grid gap-3 text-sm">
                  {candidates.map((candidate) => (
                    <li key={candidate.id} className="grid min-w-0 gap-1 whitespace-pre-line [overflow-wrap:anywhere]">
                      <span className="font-semibold">{candidateDisplayName(candidate)}</span>
                      <div className="min-w-0">{render(candidate)}</div>
                    </li>
                  ))}
                </ul>
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <div role="region" aria-label="Tabla de comparación de candidatos" aria-describedby="candidate-compare-description"
        tabIndex={0}
        className="company-panel hidden min-w-0 max-w-full overflow-x-auto md:block focus-visible:outline-2 focus-visible:outline-primary"
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
          event.preventDefault();
          event.currentTarget.scrollBy({ left: event.key === "ArrowRight" ? 120 : -120 });
        }}>
        <table className={candidates.length > 2 ? "w-full min-w-[37rem] table-fixed border-collapse text-left text-sm" :
          "w-full min-w-[28rem] table-fixed border-collapse text-left text-sm"}
          aria-label="Datos de las candidaturas seleccionadas">
          <colgroup>
            <col className="w-28 sm:w-36" />
            {candidates.map((candidate) => <col key={candidate.id} />)}
          </colgroup>
          <thead>
            <tr>
              <th scope="col" className="px-3 py-3 text-uam-muted">Participante</th>
              {candidates.map((candidate) => (
                <th key={candidate.id} scope="col" className="px-3 py-3 [overflow-wrap:anywhere]">
                  {candidateDisplayName(candidate)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, render]) => (
              <tr key={label} className="odd:bg-[#F0F5F5]">
                <th scope="row" className="px-3 py-3 align-top font-medium text-uam-muted">{label}</th>
                {candidates.map((candidate) => (
                  <td key={candidate.id} className="whitespace-pre-line px-3 py-3 align-top [overflow-wrap:anywhere]">
                    {render(candidate)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" className="px-3 py-3 font-medium text-uam-muted">Acciones</th>
              {candidates.map((candidate) => (
                <td key={candidate.id} className="px-3 py-3 align-top">
                  {actions(candidate)}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
      {feedback && (
        <p role={feedback.error ? "alert" : "status"}
          className={feedback.error ? "text-sm text-destructive" : "text-sm text-uam-success"}>
          {feedback.message}
        </p>
      )}
      <Button type="button" variant="outline" className="justify-self-start" onClick={onBack}>
        <ArrowLeft className="size-4" aria-hidden="true" />
        Volver a candidatos
      </Button>
    </section>
  );
}
