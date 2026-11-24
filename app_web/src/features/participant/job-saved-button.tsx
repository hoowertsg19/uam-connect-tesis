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
      variant={icon ? "ghost" : "secondary"}
      size={icon ? "icon" : "sm"}
      className={dashboard ? "participant-job__save" : icon ? "border-border" : "whitespace-normal sm:whitespace-normal"}
      aria-label={`Guardar ${title}`}
      aria-pressed={pressed}
      loading={loading}
      disabled={Boolean(error)}
      onClick={() => void toggle()}
    >
      <Bookmark fill={pressed ? "currentColor" : "none"} aria-hidden="true" />
      {!icon && (pressed ? "Quitar de guardadas" : "Guardar vacante")}
    </Button>
    {error && <p className={dashboard ? "participant-job__error" : "text-sm text-destructive"} role="alert">
      {error.message} Actualiza la vista para comprobar si se guardó el cambio.
    </p>}
  </>;
}
