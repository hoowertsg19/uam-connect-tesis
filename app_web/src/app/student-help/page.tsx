"use client";

import Link from "next/link";
import { ParticipantLayout } from "@/components/layout/participant-layout";
import { Button } from "@/components/ui/button";
import { ProtectedRouteGuard } from "@/features/auth/components/protected-route-guard";
import { vacancyDestinations, vacancyPanel, vacancyWorkspace } from "@/features/participant/job-catalog";

const topics = [
  ["¿Quién puede ver mi CV?", "El CV es privado. El acceso a documentos de una postulación requiere autenticación y autorización para esa candidatura."],
  ["¿Dónde reviso mis postulaciones?", "Abre Postulaciones para consultar su estado y el historial. Puedes retirar la candidatura o reemplazar el CV mientras siga Enviada."],
  ["¿Por qué debo iniciar sesión en otra pestaña?", "La sesión web se mantiene aislada por pestaña."],
  ["¿Qué hago si un recurso ya no está disponible?", "Vuelve al listado para consultar los recursos que siguen disponibles para tu cuenta."],
  ["¿Cómo recupero mi acceso?", "Usa la opción de recuperación desde el inicio de sesión. El cambio de contraseña desde Configuración requiere volver a iniciar sesión."],
] as const;

export default function StudentHelpPage() {
  return <ProtectedRouteGuard allowedRoles={["STUDENT", "ALUMNI"]} loginTrack="participant">
    <ParticipantLayout destinations={vacancyDestinations} activeItem="help" section="Ayuda">
      <div className={vacancyWorkspace}>
        <header className="grid gap-2">
          <h1 className="text-2xl font-semibold @xl:text-[2rem]">¿En qué podemos ayudarte?</h1>
          <p className="text-sm text-uam-muted">Guía de uso y seguridad de UAM Connect.</p>
        </header>
        <article className={vacancyPanel}>
          <dl className="grid gap-4">
            {topics.map(([question, answer]) => <div key={question} className="grid gap-1">
              <dt className="font-semibold">{question}</dt>
              <dd className="text-sm text-uam-muted">{answer}</dd>
            </div>)}
          </dl>
          <Button asChild variant="secondary" className="mt-4 justify-self-start">
            <Link href="/student-settings">Volver a configuración</Link>
          </Button>
        </article>
      </div>
    </ParticipantLayout>
  </ProtectedRouteGuard>;
}
