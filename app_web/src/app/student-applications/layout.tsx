import type { ReactNode } from "react";
import { ProtectedRouteGuard } from "@/features/auth/components/protected-route-guard";

export default function ApplicationsLayout({ children }: { children: ReactNode }) {
  return <ProtectedRouteGuard allowedRoles={["STUDENT", "ALUMNI"]} loginTrack="participant">{children}</ProtectedRouteGuard>;
}
