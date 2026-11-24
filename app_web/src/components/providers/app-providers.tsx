"use client";

import * as React from "react";

import { SessionProvider } from "@/features/auth/context/session-provider";
import { CompanyNotificationsProvider } from "@/features/company/notifications-provider";
import { ParticipantNotificationsProvider } from "@/features/participant/notifications-provider";
import { AcademicSelectionProvider } from "@/features/participant/academic-selection";

/**
 * Contenedor cliente para proveedores de estado globales (D02 por pestaña).
 * Mantiene `src/app/layout.tsx` como Server Component para metadata y fuentes.
 */
export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <ParticipantNotificationsProvider>
        <CompanyNotificationsProvider>
          <AcademicSelectionProvider>{children}</AcademicSelectionProvider>
        </CompanyNotificationsProvider>
      </ParticipantNotificationsProvider>
    </SessionProvider>
  );
}
