import type { Metadata } from "next";

import { ProtectedRouteGuard } from "@/features/auth/components/protected-route-guard";
import { StudentSkillsView } from "@/features/auth/components/student-skills-view";

export const metadata: Metadata = {
  title: "Competencias e intereses",
  description:
    "Configuración inicial de competencias, áreas y modalidades para participantes UAM Connect.",
};

export default function StudentSkillsPage() {
  return (
    <ProtectedRouteGuard
      allowedRoles={["STUDENT", "ALUMNI"]}
      loginTrack="participant"
    >
      <StudentSkillsView />
    </ProtectedRouteGuard>
  );
}
