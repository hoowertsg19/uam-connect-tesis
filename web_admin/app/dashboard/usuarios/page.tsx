"use client";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { AdminEmpty, AdminError, AdminLoading, AdminPageHeader, AdminPagination, errorMessage } from "@/components/admin/admin-ui";
import { AdminViewSwitch } from "@/components/admin/admin-view-switch";
import { dateTime, number, statusLabel } from "@/lib/adminPresentation";

import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import Link from "next/link";
import {
  Users,
  Search,
  Upload,
  CheckCircle2,
  XCircle,
  FileSpreadsheet,
  Loader2,
  Fingerprint,
  RefreshCw,
  AlertCircle,
  BookOpen,
  ChevronDown,
} from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
  const [roleFilter, setRoleFilter] = useState(params.get("role") === "ALUMNI" ? "ALUMNI" : "ALL");
  const [statusFilter, setStatusFilter] = useState(params.get("status") === "PENDING" ? "PENDING" : "ALL");
  const [searchQuery, setSearchQuery] = useState<string>(
    params.get("cif") || "",
  );

  // Datos
  const [participants, setParticipants] = useState<ParticipantRecord[]>([]);
  const [records, setRecords] = useState<InstitutionalRecord[]>([]);
  const [source, setSource] = useState<InstitutionalSource | null>(null);
  const [rosterTotal, setRosterTotal] = useState(0);
  const [rosterPage, setRosterPage] = useState(1);
  const [rosterPages, setRosterPages] = useState(0);
  const [participantLoadError, setParticipantLoadError] = useState("");
  const [rosterLoadError, setRosterLoadError] = useState("");
  const [rosterUnavailableMessage, setRosterUnavailableMessage] = useState("");
  const loadError = activeTab === "ROSTER" ? rosterLoadError : participantLoadError;
  const [rosterSearch, setRosterSearch] = useState<string>("");
  const [rosterScope, setRosterScope] = useState<"academic-pilot">();
  const [pilotRosterAvailable, setPilotRosterAvailable] = useState(false);
  const [loading, setLoading] = useState<boolean>(true);
  const requestSequence = useRef(0);
  const [selectedAlumniIds, setSelectedAlumniIds] = useState<string[]>([]);
  const [confirmBatch, setConfirmBatch] = useState(false);
  const dialogTrigger = useRef<HTMLElement | null>(null);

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
    (scope = rosterScope, view: "ROSTER" | "PARTICIPANTS" = "PARTICIPANTS", page = rosterPage) => {
      const request = ++requestSequence.current;
      return Promise.allSettled([
        getParticipants({
          role: roleFilter !== "ALL" ? roleFilter : undefined,
          approvalStatus: statusFilter !== "ALL" ? statusFilter : undefined,
          search: searchQuery || undefined,
        }),
        getInstitutionalRecords(rosterSearch, true, scope, page),
      ]).then(async ([participantResult, rosterResult]) => {
      const rosterUnavailable = rosterResult.status === "rejected" &&
        (rosterResult.reason as ApiError)?.code === "INSTITUTIONAL_SOURCE_UNAVAILABLE";
      const pilot = !scope && rosterUnavailable
        ? await getInstitutionalRecords(undefined, true, "academic-pilot").catch(() => null)
        : null;
      const succeeded = (view === "ROSTER" ? rosterResult : participantResult).status === "fulfilled";
      if (request !== requestSequence.current) return succeeded;

      if (participantResult.status === "fulfilled") {
        setParticipants(participantResult.value);
        setParticipantLoadError("");
      } else {
        setParticipants([]);
        setParticipantLoadError(errorMessage(participantResult.reason, "Vuelve a intentar la consulta de participantes."));
      }
      if (rosterResult.status === "fulfilled") {
        const result = rosterResult.value;
        setRecords(result.records);
        setRosterTotal(result.pagination.total);
        setRosterPages(result.pagination.pages ?? result.pagination.totalPages ?? 1);
        setSource(result.source);
        setPilotRosterAvailable(result.pilotAvailable === true);
        setRosterLoadError("");
        setRosterUnavailableMessage("");
      } else {
        setRecords([]);
        setRosterTotal(0);
        setRosterPages(0);
        setSource(null);
        if (!scope && rosterUnavailable) setPilotRosterAvailable(pilot?.pilotAvailable === true);
        const message = errorMessage(rosterResult.reason, "Vuelve a intentar la consulta del padrón.");
        setRosterLoadError(rosterUnavailable ? "" : message);
        setRosterUnavailableMessage(rosterUnavailable ? message : "");
      }
      setLoading(false);
      return succeeded;
      });
    },
    [roleFilter, statusFilter, searchQuery, rosterSearch, rosterScope, rosterPage],
  );

  useEffect(() => {
    const sequence = requestSequence;
    void loadData();
    return () => { sequence.current++; };
  }, [loadData]);

  const filteredParticipants = useMemo(() => {
    return participants.filter((p) => {
      if (roleFilter !== "ALL" && p.role !== roleFilter) return false;
      if (statusFilter !== "ALL" && p.approvalStatus !== statusFilter)
        return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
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

  const pendingAlumniInView = useMemo(
    () =>
      filteredParticipants.filter(
        (p) =>
          p.role === "ALUMNI" &&
          p.approvalStatus === "PENDING" &&
          !p.deactivatedAt &&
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

  const selectedInView = pendingAlumniInView.filter((participant) => selectedAlumniIds.includes(participant.id));
  const allSelected = pendingAlumniInView.length > 0 && selectedInView.length === pendingAlumniInView.length;

  const toggleSelectAllPendingAlumni = () => {
    if (allSelected) {
      setSelectedAlumniIds([]);
    } else {
      setSelectedAlumniIds(pendingAlumniInView.map((p) => p.id));
    }
  };

  // Aprobación por lote
  const handleBatchApproveAlumni = async () => {
    const idsToApprove = selectedInView.map((participant) => participant.id);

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
      setConfirmBatch(false);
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
      setRosterPage(1);
      setRosterSearch("");
      setRosterScope(res.scope);
      toast.success(res.scope ? "Padrón sintético activado" : "Fuente Excel activada", {
        description: `${res.recordCount} registros • ${res.activeStudents} estudiantes activos • ${res.activeAlumni} egresados activos. ${res.scope ? "El padrón institucional conserva su versión." : "Fuente institucional actualizada."}`,
      });
      setIsImportModalOpen(false);
      setExcelFile(null);
      setActiveTab("ROSTER");
      setLoading(true);
      if (!rosterSearch && rosterPage === 1 && rosterScope === res.scope) {
        void loadData(res.scope, "ROSTER", 1);
      }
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

  function refresh() {
    setLoading(true);
    void loadData(rosterScope, activeTab);
  }

  function changeParticipantFilter(update: (value: string) => void, value: string) {
    setSelectedAlumniIds([]);
    setLoading(true);
    update(value);
  }

  function restoreDialogFocus(event: Event) {
    event.preventDefault();
    if (dialogTrigger.current?.isConnected && !dialogTrigger.current.matches(":disabled")) {
      dialogTrigger.current.focus();
    } else {
      document.getElementById("main-content")?.focus();
    }
  }

  return (
    <div className="admin-stack">
      <AdminPageHeader
        icon={Users}
        title="Participantes y padrón"
        description="Consulta cuentas de estudiantes y egresados o verifica sus matrículas en la fuente institucional."
        actions={<Button variant="outline" onClick={refresh} disabled={loading}>
          <RefreshCw className={cn(loading && "animate-spin")} data-icon="inline-start" />
          Actualizar
        </Button>}
      />

      <AdminViewSwitch label="Vista de participantes" value={activeTab}>
        <Button variant="ghost" aria-pressed={activeTab === "PARTICIPANTS"} onClick={() => setActiveTab("PARTICIPANTS")}>
          <Users data-icon="inline-start" /> Participantes
        </Button>
        <Button variant="ghost" aria-pressed={activeTab === "ROSTER"} onClick={() => setActiveTab("ROSTER")}>
          <BookOpen data-icon="inline-start" /> Padrón institucional
        </Button>
      </AdminViewSwitch>

      <section className="admin-directory" aria-label={activeTab === "ROSTER" ? "Registros del padrón" : "Directorio de participantes"}>
        {loadError && <div className="admin-directory-inset"><AdminError message={loadError} onRetry={refresh} /></div>}

        {/* ── TAB 1: PARTICIPANTES (ESTUDIANTES Y EGRESADOS) ── */}
        {activeTab === "PARTICIPANTS" ? (
          <div className="flex flex-col">
            {/* Barra de herramientas y filtros */}
            <div className="admin-directory-toolbar">
              <div className="admin-participant-filters">
                <label className="admin-search-field">
                  <span>Buscar participantes</span>
                  <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-600" />
                  <Input
                    type="search"
                    aria-label="Buscar participantes por CIF, nombre o correo"
                    placeholder="CIF, nombre o correo"
                    value={searchQuery}
                    onChange={(e) => changeParticipantFilter(setSearchQuery, e.target.value)}
                    className="pl-9"
                  />
                  </div>
                </label>

                <div className="admin-filter-field">
                <label htmlFor="participant-role">Condición académica</label>
                <Select
                  value={roleFilter}
                  onValueChange={(v) => { if (v !== roleFilter) changeParticipantFilter(setRoleFilter, v); }}
                >
                  <SelectTrigger id="participant-role" className="w-full">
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
                </div>

                <div className="admin-filter-field">
                <label htmlFor="participant-approval">Estado de cuenta</label>
                <Select
                  value={statusFilter}
                  onValueChange={(v) => { if (v !== statusFilter) changeParticipantFilter(setStatusFilter, v); }}
                >
                  <SelectTrigger id="participant-approval" className="w-full">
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
              </div>
              <div className="admin-directory-caption">
                <p role="status">{!loading && !loadError && `${number(filteredParticipants.length)} ${filteredParticipants.length === 1 ? "participante" : "participantes"}`}</p>
                {!loading && pendingAlumniInView.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="admin-select-row">
                      <input type="checkbox" checked={allSelected} onChange={toggleSelectAllPendingAlumni} />
                      Seleccionar egresados elegibles
                    </label>
                    <Button onClick={(event) => {
                      dialogTrigger.current = event.currentTarget;
                      setConfirmBatch(true);
                    }} variant="outline" disabled={isSubmitting || selectedInView.length === 0}>
                      Aprobar lote{selectedInView.length > 0 ? ` (${selectedInView.length})` : ""}
                    </Button>
                  </div>
                )}
              </div>
            </div>

            {/* Tabla de Participantes */}
            <div>
              <Table className="admin-participant-table" aria-label="Participantes" role="table">
                <TableHeader className="bg-slate-50/70">
                  <TableRow>
                    <TableHead scope="col">Participante</TableHead>
                    <TableHead scope="col">CIF</TableHead>
                    <TableHead scope="col">Condición y carrera</TableHead>
                    <TableHead scope="col">Verificación</TableHead>
                    <TableHead scope="col">Cuenta</TableHead>
                    <TableHead scope="col">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody role="rowgroup">
                  {loading ? (
                    Array.from({ length: 3 }).map((_, idx) => (
                      <TableRow key={idx}>
                        <TableCell
                          colSpan={6}
                          className="h-14 animate-pulse bg-slate-50/50"
                        />
                      </TableRow>
                    ))
                  ) : filteredParticipants.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={6}
                        className="h-36 text-center text-slate-500"
                      >
                        {!loadError && <AdminEmpty title="No hay coincidencias" description="Prueba otro CIF, nombre o estado de cuenta." />}
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredParticipants.map((p) => {
                      const isPendingAlumni =
                        p.role === "ALUMNI" &&
                        p.approvalStatus === "PENDING" &&
                         !p.deactivatedAt &&
                         p.institutionalMatch &&
                        p.emailVerified === true;
                      const isSelected = selectedAlumniIds.includes(p.id);

                      return (
                        <TableRow key={p.id} role="row">
                          <TableCell role="cell">
                            <div className="admin-directory-identity">
                              <Link href={`/dashboard/usuarios/${encodeURIComponent(p.id)}`} className="admin-directory-link">
                                {[p.firstName, p.lastName].filter(Boolean).join(" ") || "Participante sin nombre"}
                              </Link>
                              <span>{p.email}</span>
                              {isPendingAlumni && <label className="admin-select-row">
                                <input type="checkbox" checked={isSelected} onChange={() => toggleSelectAlumni(p.id)} />
                                Seleccionar
                                <span className="sr-only"> a {p.firstName} {p.lastName}</span>
                              </label>}
                            </div>
                          </TableCell>
                          <TableCell role="cell" className="admin-directory-cif">
                            <span className="admin-mobile-label" aria-hidden="true">CIF</span> {p.cif}
                          </TableCell>
                          <TableCell role="cell">
                            <div className="admin-directory-identity">
                              <span className="font-medium text-foreground">{p.role === "STUDENT" ? "Estudiante" : "Egresado"}</span>
                              <span>{p.major || "Carrera sin especificar"}</span>
                            </div>
                          </TableCell>
                          <TableCell role="cell">
                            <div className="admin-directory-identity">
                              <span className={cn(p.institutionalMatch ? "admin-text-success" : "admin-text-warning")}>
                                {p.institutionalMatch ? "Coincide en padrón" : "Sin coincidencia activa"}
                              </span>
                              <span>{p.emailVerified ? "Correo verificado" : "Correo sin verificar"}</span>
                            </div>
                          </TableCell>
                          <TableCell role="cell">
                            <div className="flex flex-col gap-1 items-start">
                              <span className="admin-status" data-tone={p.approvalStatus === "APPROVED" ? "success" : p.approvalStatus === "REJECTED" ? "danger" : "warning"}>
                                {statusLabel(p.approvalStatus)}
                              </span>
                              {p.deactivatedAt && (
                                <span className="admin-status" data-tone="danger">Cuenta desactivada</span>
                              )}
                              {p.verifiedAt && (
                                <span className="text-xs text-muted-foreground">
                                  Identidad verificada
                                </span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell role="cell">
                            <div className="admin-row-actions">
                            {p.role === "STUDENT" ? (
                              <Button
                                size="sm"
                                variant="outline"
                                 onClick={(event) => {
                                   dialogTrigger.current = event.currentTarget;
                                   openStudentVerificationModal(p);
                                 }}
                              >
                                <Fingerprint data-icon="inline-start" />
                                Cotejar CIF
                              </Button>
                            ) : (
                              <>
                                <Button
                                  size="sm"
                                  variant="outline"
                                   onClick={(event) => {
                                     dialogTrigger.current = event.currentTarget;
                                     openAlumniDecisionModal(p, "APPROVED");
                                   }}
                                >
                                  <CheckCircle2 data-icon="inline-start" />
                                  Aprobar
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                   onClick={(event) => {
                                     dialogTrigger.current = event.currentTarget;
                                     openAlumniDecisionModal(p, "REJECTED");
                                   }}
                                  className="text-destructive"
                                >
                                  <XCircle data-icon="inline-start" />
                                  Rechazar
                                </Button>
                              </>
                            )}
                            {!p.deactivatedAt && /^[0-9]{8}$/.test(p.cif) && (
                              <Button type="button" size="sm" variant="ghost"
                                className="text-destructive"
                                 onClick={(event) => {
                                   dialogTrigger.current = event.currentTarget;
                                  setConfirmedCif("");
                                  setDeactivationError("");
                                  setDeactivationTarget(p);
                                }}
                              >
                                Desactivar cuenta
                              </Button>
                            )}
                            </div>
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
          <>
            <div className="admin-roster-source">
              <div className="admin-roster-source-info">
                <FileSpreadsheet className="admin-roster-source-icon" aria-hidden="true" />
                <div className="min-w-0">
                  <h2>{rosterScope ? "Padrón sintético" : "Padrón institucional"}</h2>
                  <p>{loading ? "Consultando fuente…" : source
                    ? <>Fuente activa: <strong>{source.filename}</strong> · {dateTime(source.activatedAt)}</>
                    : rosterUnavailableMessage || "No se pudo consultar la fuente de esta vista."}</p>
                </div>
              </div>
              <div className="admin-heading-actions">
                {pilotRosterAvailable && <Button variant={!source && !rosterScope ? "default" : "outline"} disabled={loading} onClick={() => {
                  setLoading(true);
                  setRosterPage(1);
                  setRosterScope(rosterScope ? undefined : "academic-pilot");
                }}>
                  {rosterScope ? "Ver padrón institucional" : "Ver padrón sintético"}
                </Button>}
                <Button variant={source || pilotRosterAvailable ? "outline" : "default"} onClick={(event) => {
                  dialogTrigger.current = event.currentTarget;
                  setExcelFile(null);
                  setIsImportModalOpen(true);
                }}>
                  <Upload data-icon="inline-start" />
                  {pilotRosterAvailable ? "Activar padrón sintético" : "Activar fuente Excel"}
                </Button>
              </div>
            </div>
            {(source || loading) && <div className="admin-directory-toolbar">
              <label className="admin-search-field">
                <span>Buscar en el padrón</span>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" aria-hidden="true" />
                  <Input type="search" aria-label="Buscar en padrón por CIF, nombre o carrera"
                    placeholder="CIF, nombre o carrera" value={rosterSearch}
                    onChange={(e) => {
                      setLoading(true);
                      setRosterPage(1);
                      setRosterSearch(e.target.value);
                    }} className="pl-9" />
                </div>
              </label>
              <p role="status" className="admin-roster-count">{!loading && `${number(records.length)} ${records.length === 1 ? "registro visible" : "registros visibles"} de ${number(rosterTotal)}`}</p>
            </div>}
            {loading ? <div className="admin-directory-inset"><AdminLoading rows={2} /></div>
              : records.length > 0 ? <RosterRecords records={records} />
              : !loadError && <div className="admin-directory-inset"><AdminEmpty
                title={source ? "No hay coincidencias en el padrón" : "Aún no hay una fuente activa"}
                description={source ? "Busca por otro CIF, nombre o carrera." : pilotRosterAvailable
                  ? "Puedes consultar la fuente sintética desde el selector superior."
                  : "Activa un archivo Excel institucional para consultar los registros."} /></div>}
            {!loading && rosterPages > 1 && <div className="admin-management-pagination">
              <AdminPagination page={rosterPage} pages={rosterPages} total={rosterTotal} busy={loading}
                onChange={(page) => { setLoading(true); setRosterPage(page); }} />
            </div>}
          </>
        )}
      </section>

      <Dialog open={confirmBatch} onOpenChange={(open) => !isSubmitting && setConfirmBatch(open)}>
        <DialogContent onCloseAutoFocus={restoreDialogFocus}>
          <DialogHeader>
            <DialogTitle>Aprobar egresados seleccionados</DialogTitle>
            <DialogDescription>Se habilitarán {number(selectedInView.length)} {selectedInView.length === 1 ? "cuenta seleccionada" : "cuentas seleccionadas"}. La resolución se registrará en la actividad del panel.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={isSubmitting} onClick={() => setConfirmBatch(false)}>Cancelar</Button>
            <Button disabled={isSubmitting || selectedInView.length === 0} onClick={() => void handleBatchApproveAlumni()}>
              {isSubmitting ? "Aprobando…" : "Confirmar aprobación"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deactivationTarget !== null} onOpenChange={open => {
        if (!open && !deactivating) setDeactivationTarget(null);
      }}>
        <DialogContent className="sm:max-w-lg" onCloseAutoFocus={restoreDialogFocus}>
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
        <DialogContent className="sm:max-w-lg" onCloseAutoFocus={restoreDialogFocus}>
          <DialogHeader>
            <DialogTitle>
              {modalMode === "VERIFY_STUDENT"
                ? "Cotejar CIF estudiantil"
                : "Resolver solicitud de egresado"}
            </DialogTitle>
            <DialogDescription>
              {modalMode === "VERIFY_STUDENT"
                ? "Verifique la correspondencia del CIF y correo institucional @uamv.edu.ni con el padrón oficial de la UAM."
                : "Revisa la información institucional para aprobar o rechazar la cuenta del egresado."}
            </DialogDescription>
          </DialogHeader>

          {selectedParticipant && (
            <div className="space-y-4 py-2">
              <dl className="admin-decision-info">
                <div>
                  <dt className="text-muted-foreground font-medium">Participante</dt>
                  <dd className="font-semibold">
                    {selectedParticipant.firstName}{" "}
                    {selectedParticipant.lastName}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground font-medium">CIF declarado</dt>
                  <dd className="admin-directory-cif">{selectedParticipant.cif}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground font-medium">Correo de la cuenta</dt>
                  <dd>{selectedParticipant.email}</dd>
                </div>
                {matchedRecordForSelected && (
                  <div>
                    <dt className="text-muted-foreground font-medium">Correo del padrón</dt>
                    <dd>
                      {matchedRecordForSelected.email ??
                        matchedRecordForSelected.institutionalEmail ??
                        "—"}
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="text-muted-foreground font-medium">Estado en el padrón</dt>
                  <dd>
                    {selectedParticipant.institutionalMatch ? (
                      <span className="admin-status" data-tone="success">
                        Coincidencia activa · {statusLabel(matchedRecordForSelected?.academicStatus ?? selectedParticipant.role)}
                      </span>
                    ) : matchedRecordForSelected ? (
                      <span className="admin-status" data-tone="warning">CIF en padrón sin coincidencia verificada</span>
                    ) : (
                      <span className="admin-status" data-tone="warning">Sin coincidencia institucional verificada</span>
                    )}
                  </dd>
                </div>
              </dl>

              {modalMode === "VERIFY_STUDENT" ? (
                <fieldset className="min-w-0 space-y-2" disabled={isSubmitting}>
                  <legend className="text-sm font-medium">Resultado de la verificación</legend>
                  <div className="admin-row-actions">
                    <Button
                      type="button"
                      variant={verificationResult === "VERIFIED" ? "default" : "outline"}
                      aria-pressed={verificationResult === "VERIFIED"}
                      onClick={() => setVerificationResult("VERIFIED")}
                    >
                      <CheckCircle2 data-icon="inline-start" />
                      Verificar y habilitar
                    </Button>
                    <Button
                      type="button"
                      variant={verificationResult === "REJECTED" ? "destructive" : "outline"}
                      aria-pressed={verificationResult === "REJECTED"}
                      onClick={() => setVerificationResult("REJECTED")}
                    >
                      <XCircle data-icon="inline-start" />
                      Rechazar verificación
                    </Button>
                  </div>
                </fieldset>
              ) : (
                <fieldset className="min-w-0 space-y-2" disabled={isSubmitting}>
                  <legend className="text-sm font-medium">Decisión sobre la cuenta</legend>
                  <div className="admin-row-actions">
                    <Button
                      type="button"
                      variant={decisionStatus === "APPROVED" ? "default" : "outline"}
                      aria-pressed={decisionStatus === "APPROVED"}
                      onClick={() => setDecisionStatus("APPROVED")}
                    >
                      <CheckCircle2 data-icon="inline-start" />
                      Aprobar
                    </Button>
                    <Button
                      type="button"
                      variant={decisionStatus === "REJECTED" ? "destructive" : "outline"}
                      aria-pressed={decisionStatus === "REJECTED"}
                      onClick={() => setDecisionStatus("REJECTED")}
                    >
                      <XCircle data-icon="inline-start" />
                      Rechazar
                    </Button>
                  </div>
                </fieldset>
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
                 <label htmlFor="participant-decision-reason" className="text-sm font-medium">
                   Motivo de la decisión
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
                   id="participant-decision-reason"
                   value={decisionReason}
                   onChange={(e) => setDecisionReason(e.target.value)}
                   placeholder="Describe la decisión para el registro de actividad."
                   className="admin-textarea min-h-24"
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
              variant={(modalMode === "VERIFY_STUDENT" ? verificationResult : decisionStatus) === "REJECTED" ? "destructive" : "default"}
            >
              {isSubmitting ? (
                <Loader2 className="size-4 animate-spin mr-1.5" />
              ) : null}
              {isSubmitting ? "Registrando…" : "Confirmar decisión"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Modal: Activar fuente Excel ── */}
      <Dialog
        open={isImportModalOpen}
        onOpenChange={(open) => !isImporting && setIsImportModalOpen(open)}
      >
        <DialogContent className="sm:max-w-xl" onCloseAutoFocus={restoreDialogFocus}>
          <DialogHeader>
            <DialogTitle>
              {pilotRosterAvailable ? "Activar padrón sintético" : "Activar fuente institucional"}
            </DialogTitle>
            <DialogDescription>
              Selecciona un archivo .xlsx con la hoja Padron. Guarda los CIF como texto de ocho dígitos para conservar los ceros iniciales.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="grid gap-4">
              <div className="admin-filter-field">
                <label htmlFor="roster-batch">
                  Nombre del lote
                </label>
                <Input
                  id="roster-batch"
                  value={batchName}
                  onChange={(e) => setBatchName(e.target.value)}
                  placeholder="Ej. Padron-2026-Semestre-I"
                />
              </div>
              <div className="admin-filter-field">
                <label htmlFor="roster-file">
                  Archivo Excel
                </label>
                <Input
                  id="roster-file"
                  type="file"
                  accept=".xlsx"
                  onChange={handleFileUpload}
                  className="cursor-pointer"
                />
              </div>
            </div>

            {excelFile && (
              <p role="status" className="break-words text-sm text-muted-foreground">
                Archivo seleccionado: <strong>{excelFile.name}</strong>.
              </p>
            )}

            <div className="flex items-start gap-2 rounded-xl bg-cyan-50/70 border border-cyan-200 p-3 text-xs text-cyan-900">
              <AlertCircle className="size-4 text-[#007680] shrink-0 mt-0.5" />
              <span>
                Al activar el archivo, esta versión sustituye la fuente de consulta de su ámbito. El historial de decisiones se conserva.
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
              {isImporting ? "Activando…" : "Validar y activar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function RosterRecords({ records }: { records: InstitutionalRecord[] }) {
  return (
    <div className="admin-roster-results">
      <div className="admin-roster-columns" aria-hidden="true">
        <span>Registro</span><span>Formación y matrículas</span><span>Vigencia</span>
      </div>
      <ul aria-label="Registros del padrón">
        {records.map((record) => {
          const active = record.isActive ?? record.active ?? true;
          const enrollments = record.enrollments ?? [];
          return (
            <li key={record.id} className="admin-roster-record">
              <div className="admin-directory-identity">
                <h3>{record.fullName || "Nombre sin registrar"}</h3>
                <span className="admin-directory-cif"><span className="font-normal">CIF </span><span>{record.cif}</span></span>
                <span>{record.email ?? record.institutionalEmail ?? "Correo sin registrar"}</span>
              </div>
              <div className="admin-directory-identity">
                <p>{record.career ?? record.major ?? "Carrera sin especificar"}</p>
                {record.faculty && <span>{record.faculty}</span>}
                {enrollments.length > 0 ? (
                  <details className="admin-enrollments">
                    <summary>
                      <ChevronDown aria-hidden="true" />
                      Matrículas del padrón ({number(enrollments.length)})
                    </summary>
                    <ul>
                      {enrollments.map((row) => (
                        <li key={row.programCode}>
                          <strong>{row.programName} ({row.programCode})</strong>
                          <span>{({ ACTIVE: "Matrícula activa", ALUMNI: "Matrícula de egresado", GRADUATED: "Matrícula de graduado", INACTIVE: "Matrícula inactiva" })[row.academicStatus]}</span>
                          {row.verifiedGrade !== undefined && <span>{row.verifiedGrade
                            ? `Verificado · ${row.verifiedGrade.value} · ${row.verifiedGrade.scaleCode} · ${row.verifiedGrade.academicPeriod} · Fila ${row.sourceRow}`
                            : "Promedio no disponible"}</span>}
                        </li>
                      ))}
                    </ul>
                  </details>
                ) : <span>Sin matrículas registradas</span>}
              </div>
              <div className="admin-directory-identity">
                <span className="admin-status" data-tone={active ? "success" : "neutral"}>{active ? "Vigente" : "Inactivo"}</span>
                <span>{statusLabel(record.academicStatus)}</span>
                {record.graduationYear && <span>Graduación: {record.graduationYear}</span>}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
