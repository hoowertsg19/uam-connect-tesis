"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { LoadingState } from "@/components/shared/loading-state";
import { apiClient } from "@/lib/api";
import { useSession } from "@/features/auth/context/session-provider";

type Operation = { operationStatus: "ENABLED" | "SUSPENDED"; canOperate: boolean };

export function CompanyOperationGate({ children, pending }: { children: ReactNode; pending?: ReactNode }) {
  const path = usePathname();
  if (/^\/company-notifications(?:\/|$)/.test(path)) return children;
  return <VerifiedOperation key={path} pending={pending}>{children}</VerifiedOperation>;
}

function VerifiedOperation({ children, pending }: { children: ReactNode; pending?: ReactNode }) {
  const { signOut } = useSession();
  const [state, setState] = useState<Operation | "error" | null>(null);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let current: AbortController | undefined;
    function read() {
      current?.abort();
      const query = new AbortController();
      current = query;
      void apiClient.get<Operation>("/company/operation-status", { auth: "required", signal: query.signal })
        .then((data) => {
          if (query.signal.aborted) return;
          setState(data?.operationStatus === "SUSPENDED" || (data?.operationStatus === "ENABLED" && data.canOperate) ? data : "error");
        })
        .catch(() => { if (!query.signal.aborted) setState((current) => current ?? "error"); });
    }
    read();
    const timer = window.setInterval(read, 30000);
    window.addEventListener("focus", read);
    return () => {
      current?.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", read);
    };
  }, [refresh]);

  if (state && state !== "error" && state.canOperate) return children;
  if (!state) return pending ?? <LoadingState title="Comprobando la habilitación empresarial" />;
  const suspended = state !== "error" && state.operationStatus === "SUSPENDED";
  return (
    <section className="mx-auto my-8 max-w-xl space-y-4 rounded-xl border border-border bg-card p-5 sm:my-16 sm:p-7" aria-labelledby="company-operation-title">
      <h1 id="company-operation-title" className="text-2xl font-bold">{suspended ? "Empresa suspendida" : "No pudimos verificar la habilitación"}</h1>
      <p role="status" className="text-sm text-muted-foreground">
        {suspended ? "Las operaciones empresariales están temporalmente deshabilitadas. Puedes consultar tus avisos o contactar con la administración de UAM Connect para solicitar asistencia." : "Actualiza el estado de tu cuenta para continuar."}
      </p>
      <div className="flex flex-wrap gap-3">
        <Button type="button" onClick={() => setRefresh((n) => n + 1)}>Actualizar estado</Button>
        <Button variant="outline" asChild><Link href="/company-notifications">Consultar avisos</Link></Button>
        <Button variant="ghost" onClick={() => void signOut("logged_out")}>Cerrar sesión</Button>
      </div>
    </section>
  );
}
