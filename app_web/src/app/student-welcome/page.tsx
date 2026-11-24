import type { Metadata } from "next";

import { ProtectedRouteGuard } from "@/features/auth/components/protected-route-guard";
import { StudentWelcomeView } from "@/features/auth/components/student-welcome-view";

export const metadata: Metadata = {
  title: "Bienvenida participante",
  description:
    "Introducción inicial para estudiantes y egresados en UAM Connect.",
};

export default function StudentWelcomePage() {
  return (
    <ProtectedRouteGuard
      allowedRoles={["STUDENT", "ALUMNI"]}
      loginTrack="participant"
    >
      <StudentWelcomeView />
    </ProtectedRouteGuard>
  );
}
