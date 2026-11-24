"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { request } from "@/lib/apiClient";

export function InternshipManagementLink() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    const abort = new AbortController();
    void request<{ enabled: boolean }>("/admin/internships/availability", { signal: abort.signal })
      .then((value) => { if (!abort.signal.aborted) setEnabled(value.enabled); })
      .catch(() => {});
    return () => abort.abort();
  }, []);
  return enabled ? <Button asChild variant="outline" className="mb-4"><Link href="/dashboard/pasantias">Gestionar pasantías</Link></Button> : null;
}
