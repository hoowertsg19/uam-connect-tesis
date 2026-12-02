"use client";

import { useRef, useState } from "react";
import { Bookmark } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useApiRequest } from "@/hooks/use-api-request";
import { toggleSavedJob } from "./dashboard-api";

export function JobSavedButton({ id, title, saved, onSaved, icon = false, dashboard = false }: {
  id: string;
  title: string;
  saved: boolean;
  onSaved?: (saved: boolean) => void;
  icon?: boolean;
  dashboard?: boolean;
}) {
  const { execute, loading, error } = useApiRequest<{ saved: boolean }>();
  const [confirmed, setConfirmed] = useState<boolean | null>(null);
  const pending = useRef(false);
  const pressed = confirmed ?? saved;
  const action = pressed ? "Quitar de guardadas" : "Guardar vacante";

  async function toggle() {
    if (pending.current) return;
    pending.current = true;
    try {
      const result = await execute((signal) => toggleSavedJob(id, signal));
      if (result) {
        setConfirmed(result.saved);
        onSaved?.(result.saved);
      }
    } finally {
      pending.current = false;
    }
  }

  return <>
    <Button
      variant={dashboard ? "outline" : icon ? "ghost" : "secondary"}
      size={icon ? "icon" : "sm"}
      className={icon ? "border-border" : "whitespace-normal sm:whitespace-normal"}
      aria-label={icon || dashboard ? `Guardar ${title}` : `${action}: ${title}`}
      aria-pressed={icon || dashboard ? pressed : undefined}
      data-campus-save={confirmed === null ? undefined : String(confirmed)}
      loading={loading}
      disabled={Boolean(error)}
      onClick={() => void toggle()}
    >
      <Bookmark key={String(pressed)} fill={pressed ? "currentColor" : "none"} aria-hidden="true" />
      {dashboard ? (pressed ? "Guardada" : "Guardar") : !icon && action}
    </Button>
    {error && <p className="text-sm text-destructive" role="alert">
      {error.message} Actualiza la vista para comprobar si se guardó el cambio.
    </p>}
  </>;
}
