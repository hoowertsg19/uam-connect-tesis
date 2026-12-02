import type { ReactNode } from "react";

import { ParticipantLayout } from "@/components/layout/participant-layout";
import { ProtectedRouteGuard } from "@/features/auth/components/protected-route-guard";

export default function ParticipantRoutesLayout({ children }: { children: ReactNode }) {
  return (
    <ProtectedRouteGuard allowedRoles={["STUDENT", "ALUMNI"]} loginTrack="participant">
      <ParticipantLayout>{children}</ParticipantLayout>
    </ProtectedRouteGuard>
  );
}
