import Link from "next/link";
import { ArrowLeft, ChevronDown, ChevronRight, ClipboardList, FileText, ShieldCheck } from "lucide-react";
import { ParticipantPageHeading } from "@/components/layout/participant-workspace";
import { Button } from "@/components/ui/button";

const topics = [
  ["¿Quién puede ver mi CV?", "El CV es privado. El acceso a documentos de una postulación requiere autenticación y autorización para esa candidatura."],
  ["¿Dónde reviso mis postulaciones?", "Abre Postulaciones para consultar su estado y el historial. Puedes retirar la candidatura o reemplazar el CV mientras siga Enviada."],
  ["¿Por qué debo iniciar sesión en otra pestaña?", "La sesión web se mantiene aislada por pestaña."],
  ["¿Qué hago si un recurso ya no está disponible?", "Vuelve al listado para consultar los recursos que siguen disponibles para tu cuenta."],
  ["¿Cómo recupero mi acceso?", "En la pantalla de acceso, selecciona «¿Olvidaste tu contraseña?» y sigue las instrucciones de recuperación."],
] as const;

const resources = [
  ["/student-applications", "Mis postulaciones", ClipboardList],
  ["/student-profile", "Mi perfil y CV", FileText],
  ["/privacidad", "Aviso de privacidad", ShieldCheck],
] as const;

export default function StudentHelpPage() {
  return (
    <div className="campus-workspace campus-enter">
      <ParticipantPageHeading section="help" title="¿En qué podemos ayudarte?" description="Resuelve dudas sobre tus postulaciones, tu CV y el acceso a tu cuenta." />
      <div className="campus-two-column">
        <section className="campus-panel campus-help-faq" aria-labelledby="campus-faq-heading">
          <h2 id="campus-faq-heading" className="campus-section-title">Preguntas frecuentes</h2>
          <div>
            {topics.map(([question, answer]) => (
              <details key={question} className="campus-disclosure campus-help-question">
                <summary className="campus-disclosure-heading"><span>{question}</span><ChevronDown aria-hidden="true" /></summary>
                <p className="pb-3 text-sm text-uam-muted">{answer}</p>
              </details>
            ))}
          </div>
        </section>
        <nav className="campus-panel campus-help-links" aria-labelledby="campus-help-links">
          <h2 id="campus-help-links" className="campus-section-title">Enlaces útiles</h2>
          {resources.map(([href, label, Icon]) => <Link className="campus-help-link" key={href} href={href}>
            <Icon aria-hidden="true" /><span>{label}</span><ChevronRight aria-hidden="true" />
          </Link>)}
        </nav>
      </div>
      <Button asChild variant="secondary" className="justify-self-start">
        <Link href="/student-settings"><ArrowLeft aria-hidden="true" /> Volver a configuración</Link>
      </Button>
    </div>
  );
}
