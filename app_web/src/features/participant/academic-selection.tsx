"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { useSession } from "@/features/auth/context/session-provider";

const AcademicSelection = createContext<{
  enrollmentId: string | null;
  select: (id: string | null) => void;
}>({ enrollmentId: null, select: () => {} });

export function AcademicSelectionProvider({ children }: { children: ReactNode }) {
  const { user, sessionEpoch } = useSession();
  const scope = useMemo(() => ({ userId: user?.id, sessionEpoch }), [user?.id, sessionEpoch]);
  const [selection, setSelection] = useState<{ scope: typeof scope; id: string | null }>();
  const value = useMemo(() => ({
    enrollmentId: selection?.scope === scope ? selection.id : null,
    select: (id: string | null) => setSelection({ scope, id }),
  }), [scope, selection]);
  return <AcademicSelection.Provider value={value}>{children}</AcademicSelection.Provider>;
}

export function useAcademicSelection() {
  return useContext(AcademicSelection);
}
