"use client";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { AdminLoading } from "@/components/admin/admin-ui";
import { statusLabel } from "@/lib/adminPresentation";

import { useEffect, useState, useCallback, useMemo } from "react";
import {
  Users,
  GraduationCap,
  ShieldCheck,
  Search,
  Upload,
  CheckCircle2,
  XCircle,
  FileSpreadsheet,
  Loader2,
  Fingerprint,
  CheckSquare,
  Square,
  RefreshCw,
  AlertCircle,
  BookOpen,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import {
  getParticipants,
  getInstitutionalRecords,
  importInstitutionalRecordsFile,
  verifyStudent,
  decideAlumni,
  deactivateParticipant,
  approveAlumniBatch,
  type ParticipantRecord,
  type InstitutionalRecord,
  type InstitutionalSource,
  type ApiError,
} from "@/lib/apiClient";
import { cn } from "@/lib/utils";

export default function UsuariosPage() {
  return (
    <Suspense fallback={<AdminLoading />}>
      <ParticipantsContent />
    </Suspense>
  );
}
function ParticipantsContent() {
  const params = useSearchParams();
  const [activeTab, setActiveTab] = useState<"PARTICIPANTS" | "ROSTER">(
    "PARTICIPANTS",
  );

  // Filtros de Participantes
  const [roleFilter, setRoleFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>(
    params.get("cif") || "",
  );

  // Datos
  const [participants, setParticipants] = useState<ParticipantRecord[]>([]);
  const [records, setRecords] = useState<InstitutionalRecord[]>([]);
  const [source, setSource] = useState<InstitutionalSource | null>(null);
  const [participantLoadError, setParticipantLoadError] = useState("");
  const [rosterLoadError, setRosterLoadError] = useState("");
  const loadError = activeTab === "ROSTER" ? rosterLoadError : participantLoadError;
  const [rosterSearch, setRosterSearch] = useState<string>("");
  const [rosterScope, setRosterScope] = useState<"academic-pilot">();
  const [pilotRosterAvailable, setPilotRosterAvailable] = useState(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedAlumniIds, setSelectedAlumniIds] = useState<string[]>([]);

  // Modal de decisión individual (Egresado / Estudiante)
  const [selectedParticipant, setSelectedParticipant] =
    useState<ParticipantRecord | null>(null);
  const [modalMode, setModalMode] = useState<
    "VERIFY_STUDENT" | "DECIDE_ALUMNI" | null
  >(null);
  const [decisionStatus, setDecisionStatus] = useState<"APPROVED" | "REJECTED">(
    "APPROVED",
  );
  const [verificationResult, setVerificationResult] = useState<
    "VERIFIED" | "REJECTED"
  >("VERIFIED");
  const [evidenceReference, setEvidenceReference] = useState("");
  const [decisionReason, setDecisionReason] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const [deactivationTarget, setDeactivationTarget] = useState<ParticipantRecord | null>(null);
  const [confirmedCif, setConfirmedCif] = useState("");
  const [deactivationError, setDeactivationError] = useState("");
  const [deactivating, setDeactivating] = useState(false);

  // Modal de Importación de Padrón
  const [isImportModalOpen, setIsImportModalOpen] = useState<boolean>(false);
  const [batchName, setBatchName] = useState<string>(
    `Padrón-UAM-${new Date().toISOString().slice(0, 10)}`,
  );
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [isImporting, setIsImporting] = useState<boolean>(false);

  async function submitDeactivation() {
    if (!deactivationTarget || confirmedCif !== deactivationTarget.cif || deactivating) return;
    setDeactivating(true);
    setDeactivationError("");
    try {
      const { deactivatedAt } = await deactivateParticipant(deactivationTarget.id, confirmedCif);
      setParticipants(previous => previous.map(participant =>
        participant.id === deactivationTarget.id ? { ...participant, deactivatedAt } : participant,
      ));
      setDeactivationTarget(null);
      toast.success("Cuenta desactivada", { description: "Se revocaron las sesiones vigentes." });
    } catch (error) {
      setDeactivationError((error as ApiError)?.error || "No se pudo desactivar la cuenta.");
    } finally {
      setDeactivating(false);
    }
  }

  const loadData = useCallback(
    (scope = rosterScope) =>
      Promise.allSettled([
        getParticipants({
          role: roleFilter !== "ALL" ? roleFilter : undefined,
          approvalStatus: statusFilter !== "ALL" ? statusFilter : undefined,
          search: searchQuery || undefined,
        }),
        getInstitutionalRecords(rosterSearch || undefined, true, scope),
      ])
        .then(([participantResult, rosterResult]) => {
          const errorMessage = (error: unknown) =>
            (error as ApiError)?.error || "Comprueba la conexión y vuelve a intentar.";
          if (participantResult.status === "fulfilled") {
            setParticipants(participantResult.value);
            setParticipantLoadError("");
          } else {
            setParticipants([]);
            setParticipantLoadError(errorMessage(participantResult.reason));
          }
          if (rosterResult.status === "fulfilled") {
            setRecords(rosterResult.value.records);
            setSource(rosterResult.value.source);
            setPilotRosterAvailable(rosterResult.value.pilotAvailable === true);
            setRosterLoadError("");
          } else {
            const message = errorMessage(rosterResult.reason);
            setRecords([]);
            setSource(null);
            setRosterLoadError(message);
            toast.error("No se pudo cargar el padrón", { description: message });
          }
          return participantResult.status === "fulfilled" && rosterResult.status === "fulfilled";
        })
        .finally(() => setLoading(false)),
    [roleFilter, statusFilter, searchQuery, rosterSearch, rosterScope],
  );

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredParticipants = useMemo(() => {
    return participants.filter((p) => {
      if (roleFilter !== "ALL" && p.role !== roleFilter) return false;
      if (statusFilter !== "ALL" && p.approvalStatus !== statusFilter)
        return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const fullName = `${p.firstName} ${p.lastName}`.toLowerCase();
        return (
          fullName.includes(q) ||
          p.cif.toLowerCase().includes(q) ||
          p.email.toLowerCase().includes(q) ||
          (p.major && p.major.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [participants, roleFilter, statusFilter, searchQuery]);

  const filteredRecords = useMemo(() => {
    if (!rosterSearch.trim()) return records;
    const q = rosterSearch.toLowerCase();
    return records.filter(
      (r) =>
        r.cif.toLowerCase().includes(q) ||
        (r.fullName ?? "").toLowerCase().includes(q) ||
        (r.email ?? r.institutionalEmail ?? "").toLowerCase().includes(q) ||
        (r.career ?? r.major ?? "").toLowerCase().includes(q),
    );
  }, [records, rosterSearch]);

  const pendingAlumniInView = useMemo(
    () =>
      filteredParticipants.filter(
        (p) =>
          p.role === "ALUMNI" &&
          p.approvalStatus === "PENDING" &&
          p.institutionalMatch &&
          p.emailVerified === true,
      ),
    [filteredParticipants],
  );

  const toggleSelectAlumni = (id: string) => {
    setSelectedAlumniIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleSelectAllPendingAlumni = () => {
    if (
      pendingAlumniInView.length > 0 &&
      selectedAlumniIds.length === pendingAlumniInView.length
    ) {
      setSelectedAlumniIds([]);
    } else {
      setSelectedAlumniIds(pendingAlumniInView.map((p) => p.id));
    }
  };

  // Aprobación por lote
  const handleBatchApproveAlumni = async () => {
    const idsToApprove =
      selectedAlumniIds.length > 0
        ? selectedAlumniIds
        : pendingAlumniInView
            .filter((a) => a.institutionalMatch)
            .map((a) => a.id);

    if (idsToApprove.length === 0) {
      toast.warning("Seleccione al menos un egresado pendiente para aprobar.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await approveAlumniBatch({
        userIds: idsToApprove,
        status: "APPROVED",
      });
      if (!(await loadData()))
        throw {
          error:
            "La decisión se registró, pero no se pudo refrescar la lista. Reintente la consulta antes de otra decisión.",
        };
      toast.success("Lote de egresados aprobado", {
        description: `Se habilitaron ${res.approved} cuenta(s) de egresados coincidentes.`,
      });
      setSelectedAlumniIds([]);
    } catch (err: unknown) {
      const apiErr = err as ApiError;
      toast.error("No se pudo aprobar el lote", {
        description: apiErr?.error || "No se modificaron las cuentas.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Abrir modal de verificación estudiantil
  const openStudentVerificationModal = (participant: ParticipantRecord) => {
    setSelectedParticipant(participant);
    setVerificationResult(
      participant.institutionalMatch ? "VERIFIED" : "REJECTED",
    );
    setDecisionReason("");
    setEvidenceReference("");
    setModalMode("VERIFY_STUDENT");
  };

  // Abrir modal de decisión de egresado
  const openAlumniDecisionModal = (
    participant: ParticipantRecord,
    initialDecision: "APPROVED" | "REJECTED",
  ) => {
    setSelectedParticipant(participant);
    setDecisionStatus(initialDecision);
    setDecisionReason("");
    setEvidenceReference("");
    setModalMode("DECIDE_ALUMNI");
  };

  const handleConfirmParticipantModal = async () => {
    if (!selectedParticipant || !modalMode) return;
    const approving =
      modalMode === "VERIFY_STUDENT"
        ? verificationResult === "VERIFIED"
        : decisionStatus === "APPROVED";
    if (approving && selectedParticipant.emailVerified !== true) {
      toast.error(
        "El titular debe verificar primero su correo mediante el código recibido.",
      );
      return;
    }

    if (
      modalMode === "DECIDE_ALUMNI" &&
      (decisionStatus === "REJECTED" ||
        !selectedParticipant.institutionalMatch) &&
      decisionReason.trim().length < 5
    ) {
      toast.error("Justificación requerida", {
        description:
          "Debe ingresar un motivo de al menos 5 caracteres para rechazar o aprobar por excepción la solicitud.",
      });
      return;
    }

    if (
      modalMode === "VERIFY_STUDENT" &&
      verificationResult === "REJECTED" &&
      decisionReason.trim().length < 5
    ) {
      toast.error("Motivo requerido", {
        description:
          "Indique la observación del cotejo de CIF (mínimo 5 caracteres).",
      });
      return;
    }

    if (
      modalMode === "DECIDE_ALUMNI" &&
      decisionStatus === "APPROVED" &&
      !selectedParticipant.institutionalMatch &&
      evidenceReference.trim().length < 5
    ) {
      toast.error(
        "Registre una referencia de evidencia institucional autorizada de al menos 5 caracteres.",
      );
      return;
    }
    setIsSubmitting(true);
    try {
      if (modalMode === "VERIFY_STUDENT") {
        await verifyStudent(selectedParticipant.id, {
          institutionalRecordId:
            selectedParticipant.institutionalRecordId ?? undefined,
          cif: selectedParticipant.cif,
          verificationResult,
          reason: decisionReason.trim() || undefined,
        });
        if (!(await loadData()))
          throw {
            error:
              "Se registró la verificación; no se pudo refrescar la lista.",
          };
        toast.success("Titularidad estudiantil registrada", {
          description: `CIF ${selectedParticipant.cif} marcado como ${verificationResult}.`,
        });
      } else {
        await decideAlumni(selectedParticipant.id, {
          status: decisionStatus,
          reason: decisionReason.trim() || undefined,
          evidenceReference: evidenceReference.trim() || undefined,
        });
        if (!(await loadData()))
          throw {
            error: "Se registró la decisión; no se pudo refrescar la lista.",
          };
        toast.success(
          decisionStatus === "APPROVED"
            ? "Egresado aprobado"
            : "Solicitud de egresado rechazada",
          {
            description: `Decisión aplicada para ${selectedParticipant.firstName} ${selectedParticipant.lastName}.`,
          },
        );
      }
      setModalMode(null);
      setSelectedParticipant(null);
    } catch (err: unknown) {
      const apiErr = err as ApiError;
      toast.error("No se pudo registrar la decisión", {
        description: apiErr?.error || "Conserva los datos e intenta de nuevo.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Se activa una versión de la fuente Excel; no se copian filas a PostgreSQL.
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setExcelFile(null);
    if (!file) return;
    if (
      file.size > 5 * 1024 * 1024 ||
      !file.name.toLowerCase().endsWith(".xlsx")
    ) {
      toast.error("Seleccione un Excel .xlsx de hasta 5 MB.");
      e.target.value = "";
      return;
    }
    setExcelFile(file);
  };

  const handleImportSubmit = async () => {
    if (!excelFile) {
      toast.error("Seleccione el archivo Excel de la fuente institucional.");
      return;
    }
    setIsImporting(true);
    try {
      const res = await importInstitutionalRecordsFile(excelFile, batchName);
      if (!(await loadData(res.scope)))
        throw {
          error:
            "La fuente se activó, pero no se pudo consultar la versión activa. Reintente la consulta.",
        };
      setRosterScope(res.scope);
      toast.success(res.scope ? "Padrón sintético activado" : "Fuente Excel activada", {
        description: `${res.recordCount} registros • ${res.activeStudents} estudiantes activos • ${res.activeAlumni} egresados activos. ${res.scope ? "El padrón institucional conserva su versión." : "Fuente institucional actualizada."}`,
      });
      setIsImportModalOpen(false);
      setExcelFile(null);
      setActiveTab("ROSTER");
    } catch (err: unknown) {
      toast.error("No se pudo confirmar la activación", {
        description:
          (err as ApiError)?.error || "Revisa el archivo y vuelve a intentar.",
      });
    } finally {
      setIsImporting(false);
    }
  };

  const matchedRecordForSelected = useMemo(() => {
    if (!selectedParticipant) return null;
    return records.find((r) => r.cif === selectedParticipant.cif) ?? null;
  }, [records, selectedParticipant]);

  return (
    <div className="flex flex-col gap-6 max-w-[1400px] mx-auto pb-10 relative">
      {loadError && (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-700"
        >
          {loadError}
        </p>
      )}
      {activeTab === "ROSTER" && !loadError && (
        <p className="rounded-xl border p-4 text-sm break-all">
          {source ? (
            <>
              Fuente Excel: <strong>{source.filename}</strong> · Activada{" "}
              {new Date(source.activatedAt).toLocaleString("es-NI")}
            </>
          ) : (
            "No hay una fuente Excel activa. Seleccione un archivo para activarla."
          )}
        </p>
      )}
      {/* ── KPIs Rápidos de Identidad Institucional ── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="bg-white/70 backdrop-blur-md border-white/60 shadow-sm">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Padrón Institucional (CIF)
              </p>
              <p className="text-2xl font-extrabold text-slate-800 mt-1">
                {records.length}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Registros académicos activos
              </p>
            </div>
            <div className="size-11 rounded-2xl bg-[#007680]/10 text-[#007680] flex items-center justify-center">
              <BookOpen className="size-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white/70 backdrop-blur-md border-white/60 shadow-sm">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Estudiantes por verificar
              </p>
              <p className="text-2xl font-extrabold text-slate-800 mt-1">
                {
                  participants.filter(
                    (p) => p.role === "STUDENT" && !p.verifiedAt,
                  ).length
                }
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Titularidad estudiantil frente al padrón
              </p>
            </div>
            <div className="size-11 rounded-2xl bg-cyan-100 text-cyan-700 flex items-center justify-center">
              <Fingerprint className="size-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white/70 backdrop-blur-md border-white/60 shadow-sm">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Egresados Pendientes
              </p>
              <p className="text-2xl font-extrabold text-amber-600 mt-1">
                {
                  participants.filter(
                    (p) =>
                      p.role === "ALUMNI" && p.approvalStatus === "PENDING",
                  ).length
                }
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Requieren autorización antes de postular
              </p>
            </div>
            <div className="size-11 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center">
              <GraduationCap className="size-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ── Contenedor Principal con Pestañas (Participantes / Padrón CIF) ── */}
      <Card className="shadow-2xl shadow-slate-200/40 border-white/60 bg-white/70 backdrop-blur-xl rounded-3xl overflow-hidden">
        {/* Cabecera + Selector de Pestañas */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-6 sm:p-8 border-b border-slate-200/70 bg-white/40">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Users className="size-5 text-[#007680]" />
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-800">
                Participantes y padrón institucional
              </h1>
            </div>
            <p className="text-sm text-slate-500 max-w-2xl">
              Gestione el padrón oficial de CIFs de la Universidad Americana
              (UAM), verifica la identidad de los estudiantes y autoriza cuentas
              de egresados, de forma individual o por lote.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-2xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setActiveTab("PARTICIPANTS")}
                className={cn(
                  "px-4 py-2 rounded-xl text-xs font-bold transition-shadow focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006b76]",
                  activeTab === "PARTICIPANTS"
                    ? "bg-[#007680] text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900",
                )}
              >
                Participantes (Estudiantes y Egresados)
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("ROSTER")}
                className={cn(
                  "px-4 py-2 rounded-xl text-xs font-bold transition-shadow focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006b76]",
                  activeTab === "ROSTER"
                    ? "bg-[#007680] text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900",
                )}
              >
                Padrón institucional
              </button>
            </div>

            <Button
              variant="outline"
              size="icon"
              onClick={() => {
                setLoading(true);
                void loadData();
              }}
              title="Recargar datos"
              className="rounded-xl border-slate-200"
            >
              <RefreshCw className={cn("size-4", loading && "animate-spin")} />
            </Button>
          </div>
        </div>

        {/* ── TAB 1: PARTICIPANTES (ESTUDIANTES Y EGRESADOS) ── */}
        {activeTab === "PARTICIPANTS" ? (
          <div className="flex flex-col">
            {/* Barra de herramientas y filtros */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-6 border-b border-slate-100 bg-slate-50/50">
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-600" />
                  <Input
                    type="search"
                    aria-label="Buscar participantes por CIF, nombre o correo"
                    placeholder="Buscar por CIF, nombre o correo..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9 h-10 rounded-xl bg-white"
                  />
                </div>

                <Select
                  value={roleFilter}
                  onValueChange={(v) => setRoleFilter(v ?? "ALL")}
                >
                  <SelectTrigger aria-label="Rol académico" className="w-44 h-10 rounded-xl bg-white text-xs font-semibold text-slate-800">
                    <SelectValue placeholder="Rol académico" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="ALL">Todos los roles</SelectItem>
                      <SelectItem value="STUDENT">Estudiantes</SelectItem>
                      <SelectItem value="ALUMNI">Egresados</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>

                <Select
                  value={statusFilter}
                  onValueChange={(v) => setStatusFilter(v ?? "ALL")}
                >
                  <SelectTrigger aria-label="Estado de aprobación" className="w-48 h-10 rounded-xl bg-white text-xs font-semibold text-slate-800">
                    <SelectValue placeholder="Estado de aprobación" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="ALL">Cualquier estado</SelectItem>
                      <SelectItem value="PENDING">Pendiente</SelectItem>
                      <SelectItem value="APPROVED">Aprobado</SelectItem>
                      <SelectItem value="REJECTED">Rechazado</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  onClick={handleBatchApproveAlumni}
                  disabled={isSubmitting || pendingAlumniInView.length === 0}
                  className="bg-[#007680] hover:bg-[#007d8a] text-white font-semibold rounded-xl h-10 px-4 text-xs shadow-sm"
                >
                  {isSubmitting ? (
                    <Loader2 className="size-4 animate-spin mr-1.5" />
                  ) : (
                    <CheckCircle2 className="size-4 mr-1.5" />
                  )}
                  Aprobar lote seleccionado
                  {selectedAlumniIds.length > 0
                    ? ` (${selectedAlumniIds.length})`
                    : ""}
                </Button>
              </div>
            </div>

            {/* Tabla de Participantes */}
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-slate-50/70">
                  <TableRow>
                    <TableHead className="w-10 text-center">
                      <button
                        type="button"
                        onClick={toggleSelectAllPendingAlumni}
                        aria-label="Seleccionar todos los egresados pendientes"
                        className="text-slate-500 hover:text-[#007680]"
                      >
                        {pendingAlumniInView.length > 0 &&
                        selectedAlumniIds.length ===
                          pendingAlumniInView.length ? (
                          <CheckSquare className="size-4 text-[#007680]" />
                        ) : (
                          <Square className="size-4" />
                        )}
                      </button>
                    </TableHead>
                    <TableHead className="text-[11px] font-bold uppercase text-slate-600">
                      Participante
                    </TableHead>
                    <TableHead className="text-[11px] font-bold uppercase text-slate-600">
                      CIF (8 dígitos)
                    </TableHead>
                    <TableHead className="text-[11px] font-bold uppercase text-slate-600">
                      Condición
                    </TableHead>
                    <TableHead className="text-[11px] font-bold uppercase text-slate-600">
                      Carrera / Facultad
                    </TableHead>
                    <TableHead className="text-[11px] font-bold uppercase text-slate-600">
                      Cotejo Padrón
                    </TableHead>
                    <TableHead className="text-[11px] font-bold uppercase text-slate-600">
                      Estado Cuenta
                    </TableHead>
                    <TableHead className="text-[11px] font-bold uppercase text-slate-600 text-right pr-6">
                      Acciones Institucionales
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    Array.from({ length: 3 }).map((_, idx) => (
                      <TableRow key={idx}>
                        <TableCell
                          colSpan={8}
                          className="h-14 animate-pulse bg-slate-50/50"
                        />
                      </TableRow>
                    ))
                  ) : filteredParticipants.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={8}
                        className="h-36 text-center text-slate-500"
                      >
                        <ShieldCheck className="size-8 mx-auto text-slate-300 mb-2" />
                        {loadError
                          ? "No se pudo consultar la lista. Reintente la consulta."
                          : "No se encontraron participantes con los filtros aplicados."}
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredParticipants.map((p) => {
                      const isPendingAlumni =
                        p.role === "ALUMNI" &&
                        p.approvalStatus === "PENDING" &&
                        p.institutionalMatch &&
                        p.emailVerified === true;
                      const isSelected = selectedAlumniIds.includes(p.id);

                      return (
                        <TableRow key={p.id} className="hover:bg-slate-50/70">
                          <TableCell className="text-center">
                            {isPendingAlumni ? (
                              <button
                                type="button"
                                onClick={() => toggleSelectAlumni(p.id)}
                                aria-label={`Seleccionar egresado ${p.firstName}`}
                                className="text-slate-500 hover:text-[#007680]"
                              >
                                {isSelected ? (
                                  <CheckSquare className="size-4 text-[#007680]" />
                                ) : (
                                  <Square className="size-4" />
                                )}
                              </button>
                            ) : null}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col">
                              <span className="font-semibold text-slate-800 text-sm">
                                {p.firstName} {p.lastName}
                              </span>
                              <span className="text-xs text-slate-500">
                                {p.email}
                              </span>
                              <span className="text-xs text-slate-500">
                                {p.emailVerified
                                  ? "Correo verificado"
                                  : "Correo pendiente de verificación por su titular"}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="font-mono text-xs font-bold text-slate-700">
                            {p.cif}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="secondary"
                              className={cn(
                                "text-[11px] font-semibold",
                                p.role === "STUDENT"
                                  ? "bg-cyan-50 text-cyan-700 border-cyan-200"
                                  : "bg-purple-50 text-purple-700 border-purple-200",
                              )}
                            >
                              {p.role === "STUDENT" ? "Estudiante" : "Egresado"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs text-slate-600 max-w-[200px] truncate">
                            {p.major || "No especificada"}
                          </TableCell>
                          <TableCell>
                            {p.institutionalMatch ? (
                              <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 text-[11px]">
                                Coincide en Padrón
                              </Badge>
                            ) : (
                              <Badge className="bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 text-[11px]">
                                Sin coincidencia activa
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col gap-1 items-start">
                              <Badge
                                variant="secondary"
                                className={cn(
                                  "text-[10px] font-bold uppercase tracking-wider",
                                  p.approvalStatus === "APPROVED"
                                    ? "bg-emerald-100 text-emerald-800"
                                    : p.approvalStatus === "REJECTED"
                                      ? "bg-red-100 text-red-700"
                                      : "bg-orange-100 text-orange-700",
                                )}
                              >
                                {statusLabel(p.approvalStatus)}
                              </Badge>
                              {p.deactivatedAt && (
                                <Badge className="bg-red-100 text-red-800">Cuenta desactivada</Badge>
                              )}
                              {p.verifiedAt && (
                                <span className="text-[10px] text-emerald-600 font-medium">
                                  Identidad verificada
                                </span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-right pr-6">
                            {p.role === "STUDENT" ? (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => openStudentVerificationModal(p)}
                                className="h-8 text-xs font-semibold border-cyan-200 text-[#007680] hover:bg-cyan-50 rounded-xl"
                              >
                                <Fingerprint className="size-3.5 mr-1.5" />
                                Cotejar CIF
                              </Button>
                            ) : (
                              <div className="inline-flex items-center gap-1.5">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    openAlumniDecisionModal(p, "APPROVED")
                                  }
                                  className="h-8 text-xs font-semibold border-emerald-200 text-emerald-700 hover:bg-emerald-50 rounded-xl"
                                >
                                  <CheckCircle2 className="size-3.5 mr-1" />
                                  Aprobar
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    openAlumniDecisionModal(p, "REJECTED")
                                  }
                                  className="h-8 text-xs font-semibold border-red-200 text-red-600 hover:bg-red-50 rounded-xl"
                                >
                                  <XCircle className="size-3.5 mr-1" />
                                  Rechazar
                                </Button>
                              </div>
                            )}
                            {!p.deactivatedAt && /^[0-9]{8}$/.test(p.cif) && (
                              <Button type="button" size="sm" variant="outline"
                                className="ml-1.5 h-8 rounded-xl text-xs text-red-700"
                                onClick={() => {
                                  setConfirmedCif("");
                                  setDeactivationError("");
                                  setDeactivationTarget(p);
                                }}
                              >
                                Desactivar cuenta
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        ) : (
          /* ── TAB 2: PADRÓN INSTITUCIONAL (INSTITUTIONAL RECORD) ── */
          <div className="flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-3 p-6 border-b border-slate-100 bg-slate-50/50">
              <div className="relative w-80">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-600" />
                <Input
                  type="search"
                  aria-label="Buscar en padrón por CIF, nombre o carrera"
                  placeholder="Buscar CIF, nombre o carrera en padrón..."
                  value={rosterSearch}
                  onChange={(e) => setRosterSearch(e.target.value)}
                  className="pl-9 h-10 rounded-xl bg-white"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {pilotRosterAvailable && (
                  <Button variant="outline" onClick={() => setRosterScope(rosterScope ? undefined : "academic-pilot")}>
                    {rosterScope ? "Ver padrón institucional" : "Ver padrón sintético"}
                  </Button>
                )}
                <Button
                  onClick={() => setIsImportModalOpen(true)}
                  className="bg-[#007680] hover:bg-[#007d8a] text-white font-semibold rounded-xl h-10 px-4 text-xs shadow-sm"
                >
                  <Upload className="size-4 mr-1.5" />
                  {pilotRosterAvailable ? "Activar padrón sintético" : "Activar fuente Excel"}
                </Button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-slate-50/70">
                  <TableRow>
                    <TableHead className="text-[11px] font-bold uppercase text-slate-600">
                      CIF (8 dígitos)
                    </TableHead>
                    <TableHead className="text-[11px] font-bold uppercase text-slate-600">
                      Nombre Completo
                    </TableHead>
                    <TableHead className="text-[11px] font-bold uppercase text-slate-600">
                      Correo del Padrón
                    </TableHead>
                    <TableHead className="text-[11px] font-bold uppercase text-slate-600">
                      Condición Académica
                    </TableHead>
                    <TableHead className="text-[11px] font-bold uppercase text-slate-600">
                      Carrera / Facultad
                    </TableHead>
                    <TableHead className="text-[11px] font-bold uppercase text-slate-600">
                      Graduación
                    </TableHead>
                    <TableHead className="text-[11px] font-bold uppercase text-slate-600">
                      Vigencia
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRecords.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={7}
                        className="h-36 text-center text-slate-500"
                      >
                        <FileSpreadsheet className="size-8 mx-auto text-slate-300 mb-2" />
                        {loadError
                          ? "No se pudo consultar el padrón; reintente."
                          : "No hay registros en el padrón institucional para esta búsqueda."}
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredRecords.map((rec) => {
                      const active = rec.isActive ?? rec.active ?? true;
                      return (
                        <TableRow key={rec.id} className="hover:bg-slate-50/70">
                          <TableCell className="font-mono text-xs font-bold text-[#007680]">
                            {rec.cif}
                          </TableCell>
                          <TableCell className="font-medium text-slate-800 text-sm">
                            {rec.fullName || "—"}
                          </TableCell>
                          <TableCell className="text-xs text-slate-600">
                            {rec.email ?? rec.institutionalEmail ?? "—"}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="secondary"
                              className={cn(
                                "text-[11px] font-semibold",
                                rec.academicStatus === "STUDENT"
                                  ? "bg-cyan-50 text-cyan-700"
                                  : "bg-purple-50 text-purple-700",
                              )}
                            >
                              {statusLabel(rec.academicStatus)}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs text-slate-600">
                            {rec.career ?? rec.major ?? "—"}
                            {Boolean(rec.enrollments?.length) && <details className="mt-1">
                              <summary className="cursor-pointer font-medium">Matrículas del padrón</summary>
                              <ul className="mt-2 grid gap-2">
                                {rec.enrollments?.map((row) => <li key={row.programCode}>
                                  <span className="font-medium">{row.programName} ({row.programCode})</span><br />
                                  {row.verifiedGrade
                                    ? `Verificado · ${row.verifiedGrade.value} · ${row.verifiedGrade.scaleCode} · ${row.verifiedGrade.academicPeriod} · Fila ${row.sourceRow}`
                                    : (row.verifiedGrade === null ? "Promedio no disponible" : ({ ACTIVE: "Activa", ALUMNI: "Egresada", GRADUATED: "Graduada", INACTIVE: "Inactiva" })[row.academicStatus])}
                                </li>)}
                              </ul>
                            </details>}
                          </TableCell>
                          <TableCell className="text-xs text-slate-500">
                            {rec.graduationYear ?? "—"}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="secondary"
                              className={cn(
                                "text-[10px] font-bold",
                                active
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-slate-200 text-slate-600",
                              )}
                            >
                              {active ? "ACTIVO" : "INACTIVO"}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        )}
      </Card>

      <Dialog open={deactivationTarget !== null} onOpenChange={open => {
        if (!open && !deactivating) setDeactivationTarget(null);
      }}>
        <DialogContent className="sm:max-w-[540px] rounded-3xl">
          <DialogHeader>
            <DialogTitle>Desactivar cuenta de participante</DialogTitle>
            <DialogDescription>
              Se bloquearán los inicios de sesión y se revocarán las sesiones activas. El historial y la decisión institucional se conservarán.
            </DialogDescription>
          </DialogHeader>
          {deactivationTarget && (
            <form className="space-y-4" onSubmit={event => {
              event.preventDefault();
              void submitDeactivation();
            }}>
              <div className="break-words rounded-2xl border p-3 text-sm">
                <p className="font-semibold">{deactivationTarget.firstName} {deactivationTarget.lastName}</p>
                <p>{deactivationTarget.email}</p>
                <p>CIF {deactivationTarget.cif} · {deactivationTarget.role === "STUDENT" ? "Estudiante" : "Egresado"}</p>
              </div>
              <div className="space-y-1">
                <label className="text-sm font-semibold" htmlFor="deactivation-cif">Escribe el CIF para confirmar</label>
                <Input id="deactivation-cif" value={confirmedCif} maxLength={8}
                  inputMode="numeric" pattern="[0-9]{8}" autoComplete="off" required
                  disabled={deactivating} onChange={event => setConfirmedCif(event.target.value)} />
              </div>
              {deactivationError && <p role="alert" className="text-sm text-red-700">{deactivationError}</p>}
              <DialogFooter>
                <Button type="button" variant="outline" disabled={deactivating}
                  onClick={() => setDeactivationTarget(null)}>Cancelar</Button>
                <Button type="submit" variant="destructive"
                  disabled={deactivating || confirmedCif !== deactivationTarget.cif}>
                  {deactivating ? "Desactivando…" : "Confirmar desactivación"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* ── Modal: Cotejar CIF o Decisión de Egresado ── */}
      <Dialog
        open={modalMode !== null}
        onOpenChange={(open) => {
          if (!open && !isSubmitting) {
            setModalMode(null);
            setSelectedParticipant(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-[540px] rounded-3xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-extrabold text-slate-800 flex items-center gap-2">
              <ShieldCheck className="size-5 text-[#007680]" />
              {modalMode === "VERIFY_STUDENT"
                ? "Cotejar CIF Estudiantil"
                : "Decisión Administrativa de Egresado"}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              {modalMode === "VERIFY_STUDENT"
                ? "Verifique la correspondencia del CIF y correo institucional @uamv.edu.ni con el padrón oficial de la UAM."
                : "Revisa la información institucional para aprobar o rechazar la cuenta del egresado."}
            </DialogDescription>
          </DialogHeader>

          {selectedParticipant && (
            <div className="space-y-4 py-2">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">
                    Participante:
                  </span>
                  <span className="font-bold text-slate-800">
                    {selectedParticipant.firstName}{" "}
                    {selectedParticipant.lastName}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">
                    CIF declarado:
                  </span>
                  <span className="font-mono font-bold text-[#007680]">
                    {selectedParticipant.cif}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">
                    Correo de la cuenta:
                  </span>
                  <span className="text-slate-700">
                    {selectedParticipant.email}
                  </span>
                </div>
                {matchedRecordForSelected && (
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-medium">
                      Correo del padrón:
                    </span>
                    <span className="text-slate-700">
                      {matchedRecordForSelected.email ??
                        matchedRecordForSelected.institutionalEmail ??
                        "—"}
                    </span>
                  </div>
                )}
                <div className="flex justify-between items-center pt-1 border-t border-slate-200">
                  <span className="text-slate-500 font-medium">
                    Estado en el padrón:
                  </span>
                  {rosterLoadError ? (
                    <Badge variant="outline">Padrón no disponible</Badge>
                  ) : selectedParticipant.institutionalMatch ? (
                    <Badge className="bg-emerald-100 text-emerald-800 text-[11px]">
                      Coincidencia Activa (
                      {statusLabel(
                        matchedRecordForSelected?.academicStatus ??
                          selectedParticipant.role,
                      )}
                      )
                    </Badge>
                  ) : matchedRecordForSelected ? (
                    <Badge className="bg-amber-100 text-amber-800 text-[11px]">
                      CIF en padrón sin coincidencia verificada
                    </Badge>
                  ) : (
                    <Badge className="bg-amber-100 text-amber-800 text-[11px]">
                      Excepción: No figura en lote activo
                    </Badge>
                  )}
                </div>
              </div>

              {modalMode === "VERIFY_STUDENT" ? (
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase text-slate-500">
                    Resultado de Verificación
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant={
                        verificationResult === "VERIFIED"
                          ? "default"
                          : "outline"
                      }
                      onClick={() => setVerificationResult("VERIFIED")}
                      className={cn(
                        "rounded-xl text-xs font-bold",
                        verificationResult === "VERIFIED" &&
                          "bg-[#007680] hover:bg-[#007d8a] text-white",
                      )}
                    >
                      <CheckCircle2 className="size-4 mr-1.5" />
                      Verificar y habilitar
                    </Button>
                    <Button
                      type="button"
                      variant={
                        verificationResult === "REJECTED"
                          ? "default"
                          : "outline"
                      }
                      onClick={() => setVerificationResult("REJECTED")}
                      className={cn(
                        "rounded-xl text-xs font-bold",
                        verificationResult === "REJECTED" &&
                          "bg-red-600 hover:bg-red-700 text-white",
                      )}
                    >
                      <XCircle className="size-4 mr-1.5" />
                      Rechazar verificación
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase text-slate-500">
                    Decisión sobre Egresado
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant={
                        decisionStatus === "APPROVED" ? "default" : "outline"
                      }
                      onClick={() => setDecisionStatus("APPROVED")}
                      className={cn(
                        "rounded-xl text-xs font-bold",
                        decisionStatus === "APPROVED" &&
                          "bg-emerald-600 hover:bg-emerald-700 text-white",
                      )}
                    >
                      <CheckCircle2 className="size-4 mr-1.5" />
                      Aprobar
                    </Button>
                    <Button
                      type="button"
                      variant={
                        decisionStatus === "REJECTED" ? "default" : "outline"
                      }
                      onClick={() => setDecisionStatus("REJECTED")}
                      className={cn(
                        "rounded-xl text-xs font-bold",
                        decisionStatus === "REJECTED" &&
                          "bg-red-600 hover:bg-red-700 text-white",
                      )}
                    >
                      <XCircle className="size-4 mr-1.5" />
                      Rechazar
                    </Button>
                  </div>
                </div>
              )}

              {modalMode === "DECIDE_ALUMNI" &&
                decisionStatus === "APPROVED" &&
                !selectedParticipant.institutionalMatch && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="evidence-reference"
                      className="text-xs font-bold text-slate-600"
                    >
                      Referencia de evidencia institucional autorizada
                      (obligatoria)
                    </label>
                    <Input
                      id="evidence-reference"
                      value={evidenceReference}
                      onChange={(event) =>
                        setEvidenceReference(event.target.value)
                      }
                      minLength={5}
                    />
                    <p className="text-xs text-slate-500">
                      Registre el expediente o referencia validada por la
                      institución. No incluya documentos personales en este
                      campo.
                    </p>
                  </div>
                )}
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase text-slate-500 flex items-center gap-1">
                  Motivo / Observación de Auditoría
                  {((modalMode === "DECIDE_ALUMNI" &&
                    (decisionStatus === "REJECTED" ||
                      !selectedParticipant.institutionalMatch)) ||
                    (modalMode === "VERIFY_STUDENT" &&
                      verificationResult === "REJECTED")) && (
                    <span className="text-red-600 font-bold">
                      * (Obligatorio, mín. 5 caracteres)
                    </span>
                  )}
                </label>
                <textarea
                  value={decisionReason}
                  onChange={(e) => setDecisionReason(e.target.value)}
                  placeholder="Explique el motivo de la decisión para registro en bitácora auditable..."
                  className="w-full min-h-[84px] rounded-xl border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#0099a8]"
                />
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setModalMode(null)}
              disabled={isSubmitting}
              className="rounded-xl text-xs"
            >
              Cancelar
            </Button>
            <Button
              onClick={handleConfirmParticipantModal}
              disabled={isSubmitting}
              className="bg-[#007680] hover:bg-[#007d8a] text-white rounded-xl text-xs font-semibold"
            >
              {isSubmitting ? (
                <Loader2 className="size-4 animate-spin mr-1.5" />
              ) : null}
              Confirmar Registro Auditable
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Modal: Activar fuente Excel ── */}
      <Dialog
        open={isImportModalOpen}
        onOpenChange={(open) => !isImporting && setIsImportModalOpen(open)}
      >
        <DialogContent className="sm:max-w-[640px] rounded-3xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-extrabold text-slate-800 flex items-center gap-2">
              <Upload className="size-5 text-[#007680]" />
              Activar fuente institucional Excel
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Se valida y activa la hoja Padron del archivo .xlsx como fuente
              institucional versionada. El CIF debe contener 8 dígitos como
              texto. La consulta usa esta copia administrada en el servidor; no
              existe conexión permanente con el equipo que selecciona el
              archivo.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-600">
                  Nombre del lote
                </label>
                <Input
                  value={batchName}
                  onChange={(e) => setBatchName(e.target.value)}
                  placeholder="Ej. Padron-2026-Semestre-I"
                  className="h-9 text-xs rounded-xl"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-600">
                  Seleccionar archivo .xlsx
                </label>
                <Input
                  type="file"
                  accept=".xlsx"
                  onChange={handleFileUpload}
                  className="h-9 text-xs rounded-xl cursor-pointer"
                />
              </div>
            </div>

            {excelFile && (
              <p className="rounded-xl bg-cyan-50 p-3 text-sm text-cyan-900">
                Excel seleccionado: <strong>{excelFile.name}</strong>. Se
                activará su hoja Padron.
              </p>
            )}

            <div className="flex items-start gap-2 rounded-xl bg-cyan-50/70 border border-cyan-200 p-3 text-xs text-cyan-900">
              <AlertCircle className="size-4 text-[#007680] shrink-0 mt-0.5" />
              <span>
                La versión activa sustituye la fuente de consulta. No se
                importan sus filas a PostgreSQL ni se altera el historial de
                decisiones.
              </span>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsImportModalOpen(false)}
              disabled={isImporting}
              className="rounded-xl text-xs"
            >
              Cancelar
            </Button>
            <Button
              onClick={handleImportSubmit}
              disabled={isImporting || !excelFile}
              className="bg-[#007680] hover:bg-[#007d8a] text-white rounded-xl text-xs font-semibold"
            >
              {isImporting ? (
                <Loader2 className="size-4 animate-spin mr-1.5" />
              ) : (
                <Upload className="size-4 mr-1.5" />
              )}
              Activar fuente Excel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
