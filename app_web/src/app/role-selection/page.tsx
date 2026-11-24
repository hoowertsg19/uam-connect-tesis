import type { Metadata } from "next";

import { RoleSelectionView } from "@/features/auth";
import { LegacyFlutterRedirect } from "@/features/auth/components/legacy-flutter-redirect";

export const metadata: Metadata = {
  title: "Selección de rol",
  description:
    "Elige si deseas ingresar a UAM Connect como participante (estudiante o egresado UAM) o como empresa.",
};

export default function RoleSelectionPage() {
  return <><LegacyFlutterRedirect /><RoleSelectionView /></>;
}
