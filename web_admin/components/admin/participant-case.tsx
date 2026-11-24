"use client";
import Link from "next/link";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Users, ArrowLeft } from "lucide-react";
import {
  AdminPageHeader,
  AdminError,
  AdminLoading,
  useAdminQuery,
  errorMessage,
} from "./admin-ui";
import {
  getPersonalOrigin, getPersonalOriginAvailability, getPrivateAdminSession, subscribePrivateAdminSession,
  type PrivateDisclosure,
} from "@/lib/apiClient";
import { getParticipantDetail } from "@/lib/adminManagement";
import { statusLabel } from "@/lib/adminPresentation";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
export function ParticipantCase({ id }: { id: string }) {
  const loader = useCallback(() => getParticipantDetail(id), [id]);
  const { data, loading, error, refresh } = useAdminQuery(loader);
  if (loading) return <AdminLoading />;
  if (error || !data)
    return (
      <AdminError
        message={error || "Cuenta no encontrada."}
        onRetry={() => void refresh()}
      />
    );
  const p = data.studentProfile;
  return (
    <div className="grid gap-6">
      <Button variant="ghost" asChild className="justify-self-start">
        <Link href="/dashboard/usuarios">
          <ArrowLeft data-icon="inline-start" />
          Volver a participantes
        </Link>
      </Button>
      <AdminPageHeader
        title={
          [p?.firstName, p?.lastName].filter(Boolean).join(" ") ||
          "Cuenta de participante"
        }
        description="Revisa el estado de esta cuenta antes de continuar con su validación."
        icon={Users}
      />
      <Card>
        <CardHeader>
          <CardTitle>Datos de la cuenta</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-5 sm:grid-cols-2">
            {[
              ["Correo", data.email],
              ["CIF", p?.cif || "Sin CIF"],
              ["Carrera", p?.major || "Sin carrera"],
              ["Condición", statusLabel(data.role)],
              ["Estado", statusLabel(data.approvalStatus)],
              ["Correo verificado", data.emailVerifiedAt ? "Sí" : "Pendiente"],
            ].map(([k, v]) => (
              <div key={k} className="grid gap-2">
                <dt className="text-xs text-muted-foreground">{k}</dt>
                <dd className="break-words text-sm">{v}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
        <CardFooter>
          <Button asChild>
            <Link
              href={`/dashboard/usuarios?cif=${encodeURIComponent(p?.cif || data.email)}`}
            >
              Revisar y gestionar esta cuenta
            </Link>
          </Button>
        </CardFooter>
      </Card>
      <PersonalOrigin id={id} />
    </div>
  );
}

function PersonalOrigin({ id }: { id: string }) {
  const session = useSyncExternalStore(subscribePrivateAdminSession, getPrivateAdminSession, () => null);
  return session === null ? null : <PersonalOriginForSession key={session} id={id} />;
}

function PersonalOriginForSession({ id }: { id: string }) {
  const loader = useCallback(() => getPersonalOriginAvailability(id), [id]);
  const access = useAdminQuery(loader);
  const [shown, setShown] = useState(false);
  if (access.error) return <AdminError message={access.error} onRetry={access.refresh} />;
  if (!access.data?.enabled) return null;
  return <Card>
    <CardHeader>
      <CardTitle>Información personal privada</CardTitle>
    </CardHeader>
    <CardContent className="grid gap-4">
      <p className="text-sm text-muted-foreground">Consulta restringida. El acceso queda registrado en la bitácora.</p>
      <Button type="button" className="justify-self-start" variant="outline" aria-expanded={shown}
        onClick={() => setShown(value => !value)}>{shown ? "Ocultar información personal" : "Consultar información personal"}</Button>
      {shown && <PersonalOriginDetails id={id} />}
    </CardContent>
  </Card>;
}

function disclosureLabel(value?: PrivateDisclosure | null) {
  if (value === undefined) return "Consulta suspendida";
  if (value?.state === "DECLARED") return value.value;
  if (value?.state === "DECLINED") return "Prefirió no declarar";
  return "Sin respuesta";
}

function PersonalOriginDetails({ id }: { id: string }) {
  const [state, setState] = useState<Awaited<ReturnType<typeof getPersonalOrigin>> | null>(null);
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void getPersonalOrigin(id, controller.signal).then(data => {
      if (!controller.signal.aborted) setState(data);
    }).catch(issue => {
      if (!controller.signal.aborted) setError(errorMessage(issue, "No fue posible consultar la información personal."));
    });
    return () => controller.abort();
  }, [id, attempt]);
  if (error) return <AdminError message={error} onRetry={() => { setError(""); retry(value => value + 1); }} />;
  if (!state) return <AdminLoading rows={1} />;
  return <dl className="grid gap-4 text-sm sm:grid-cols-2">
    {([
      ["País de procedencia", state.originCountry],
      ["Nacionalidad declarada", state.nationality],
      ["Departamento o región", state.department],
      ["Municipio", state.municipality],
      ["Etnicidad", disclosureLabel(state.ethnicity)],
      ["Discapacidad", disclosureLabel(state.disability)],
    ] as const).map(([label, value]) => <div key={label} className="min-w-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="break-words">{value ?? "Sin indicar"}</dd>
    </div>)}
  </dl>;
}
