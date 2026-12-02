import type { ReactNode } from "react";

import { CompanyWorkspaceGuard } from "@/components/layout/company-layout";

export default function CompanyRoutesLayout({ children }: { children: ReactNode }) {
  return <CompanyWorkspaceGuard>{children}</CompanyWorkspaceGuard>;
}
