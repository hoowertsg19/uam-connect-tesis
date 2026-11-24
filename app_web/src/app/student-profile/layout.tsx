import type { ReactNode } from "react";
import { ProtectedRouteGuard } from "@/features/auth/components/protected-route-guard";

export default function ProfileLayout({ children }: { children: ReactNode }) {
  return <ProtectedRouteGuard loginTrack="participant" allowedRoles={["STUDENT", "ALUMNI"]}>{children}</ProtectedRouteGuard>;
}
