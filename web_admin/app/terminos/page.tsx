import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Términos de Servicio y Reglas Institucionales — UAM Connect",
  description:
    "Términos y condiciones de uso de la plataforma de intermediación laboral y pasantías de la Universidad Americana (UAM).",
};

/**
 * Página pública: Términos de Servicio (Ley N.º 787 Nicaragua & RN-01..RN-15)
 */
export default function TerminosPage() {
  return (
    <main className="min-h-screen bg-slate-50 py-14 px-4">
      <article className="admin-document max-w-3xl mx-auto">
        {/* ── Encabezado ── */}
        <header className="mb-10">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm text-[#007680] hover:text-[#007a86] transition-colors mb-8 group font-medium"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="group-hover:-translate-x-0.5 transition-transform"
              aria-hidden="true"
            >
              <path d="m15 18-6-6 6-6" />
            </svg>
            Volver al Inicio de Sesión
          </Link>

          <p className="text-xs font-semibold uppercase tracking-wider text-[#007680] mb-2">
            Normativa Institucional UAM • Ley N.º 787 Nicaragua • RNF-09
          </p>
          <h1 className="text-3xl font-extrabold text-[#007680] leading-tight">
            Términos de Servicio y Condiciones de Uso
          </h1>
          <p className="mt-3 text-slate-600 leading-relaxed">
            Estos términos regulan el acceso y uso de{" "}
            <strong className="text-slate-800">UAM Connect</strong>, plataforma
            oficial de gestión de vacantes laborales y pasantías de la{" "}
            <strong className="text-slate-800">
              Universidad Americana (UAM)
            </strong>
            .
          </p>
        </header>

        {/* ── Contenido ── */}
        <div className="space-y-8 text-slate-700 leading-relaxed">
          <Seccion
            numero="1"
            titulo="Verificación Institucional de Identidad (RN-01, RN-02, RN-03)"
          >
            <ul className="list-disc pl-5 space-y-2">
              <li>
                <strong>Estudiantes Activos (STUDENT):</strong> Requieren correo
                institucional{" "}
                <code className="bg-slate-100 px-1.5 py-0.5 rounded text-[#007680] text-xs font-mono">
                  @uamv.edu.ni
                </code>
                , coincidencia con un registro vigente en el Padrón Institucional
                de CIF (<code className="font-mono text-xs">InstitutionalRecord</code>
                ) y verificación de titularidad (<code className="font-mono text-xs">EV_ID_01</code>
                ).
              </li>
              <li>
                <strong>Egresados (ALUMNI):</strong> Requieren correo
                institucional{" "}
                <code className="bg-slate-100 px-1.5 py-0.5 rounded text-[#007680] text-xs font-mono">
                  @uamv.edu.ni
                </code>{" "}
                y su CIF de 8 dígitos; permanecen en estado{" "}
                <code className="bg-slate-100 px-1.5 py-0.5 rounded text-[#007680] text-xs font-mono">
                  PENDING
                </code>{" "}
                hasta ser autorizados por la Coordinación mediante aprobación por
                lote o decisión individual (<code className="font-mono text-xs">EV_ID_02</code>
                ).
              </li>
              <li>
                <strong>Empresas Aliadas (COMPANY):</strong> Requieren aprobación
                expresa de la Coordinación (<code className="font-mono text-xs">EV_CO_01</code>
                ) y cambio obligatorio de su contraseña temporal en el primer
                inicio de sesión.
              </li>
            </ul>
          </Seccion>

          <Seccion
            numero="2"
            titulo="Publicación y Versionado Inmutable de Oportunidades (RN-04, RN-10, RN-11, RN-12)"
          >
            <ul className="list-disc pl-5 space-y-2">
              <li>
                Toda oportunidad (<strong>Vacante Laboral</strong> o{" "}
                <strong>Pasantía</strong>) debe completar los{" "}
                <strong>6 grupos obligatorios de P2</strong> (título y
                descripción, carreras objetivo, modalidad y ubicación, horario,
                datos de contacto y beneficios/condiciones) antes de enviarse a
                revisión (<code className="font-mono text-xs">EV_JOB_02</code>).
              </li>
              <li>
                Al aprobarse (<code className="font-mono text-xs">EV_JOB_03</code>
                ), el sistema genera una versión inmutable en{" "}
                <code className="bg-slate-100 px-1.5 py-0.5 rounded text-[#007680] text-xs font-mono">
                  JobVersion
                </code>{" "}
                (<code className="font-mono text-xs">EV_JOB_04</code>). Cualquier
                cambio material posterior exige pausar la oferta, editar la copia
                de trabajo y obtener nueva aprobación para publicar la versión{" "}
                <code className="font-mono text-xs">N+1</code>.
              </li>
              <li>
                Las oportunidades con postulaciones o decisiones nunca se
                eliminan físicamente; pasan a estado{" "}
                <code className="bg-slate-100 px-1.5 py-0.5 rounded text-[#007680] text-xs font-mono">
                  ARCHIVED
                </code>{" "}
                con motivo auditable (<code className="font-mono text-xs">EV_JOB_07</code>
                ).
              </li>
            </ul>
          </Seccion>

          <Seccion
            numero="3"
            titulo="Reglas de Postulación, CV Inmutable y Retiro Definitivo (RN-05 a RN-09)"
          >
            <ul className="list-disc pl-5 space-y-2">
              <li>
                <strong>Ciclo oficial de 5 estados:</strong> Las postulaciones
                transitan exclusivamente por{" "}
                <code className="font-mono text-xs">PENDING</code> (Recibida),{" "}
                <code className="font-mono text-xs">REVIEWING</code> (En
                revisión), <code className="font-mono text-xs">ACCEPTED</code>{" "}
                (Seleccionada),{" "}
                <code className="font-mono text-xs">REJECTED</code> (No
                seleccionada) y{" "}
                <code className="font-mono text-xs">WITHDRAWN</code> (Retirada).
              </li>
              <li>
                <strong>Inmutabilidad del CV (RN-09):</strong> Cada postulación
                queda vinculada al documento{" "}
                <code className="font-mono text-xs">CvDocument</code> y a la{" "}
                <code className="font-mono text-xs">JobVersion</code> vigentes al
                momento del envío (<code className="font-mono text-xs">EV_APP_01</code>
                ).
              </li>
              <li>
                <strong>Retiro definitivo (RN-07, RN-08):</strong> El
                participante puede retirar su postulación únicamente mientras
                esté en estado{" "}
                <code className="font-mono text-xs">PENDING</code> (
                <code className="font-mono text-xs">EV_APP_03</code>). El retiro
                es irreversible e impide volver a postularse a la misma
                oportunidad.
              </li>
            </ul>
          </Seccion>

          <Seccion
            numero="4"
            titulo="Alcance de Indicadores (RN-14) y Asistencia IA No Decisional (RN-15)"
          >
            <ul className="list-disc pl-5 space-y-2">
              <li>
                <strong>Indicador de Participantes Seleccionados (RN-14):</strong>{" "}
                El estado <code className="font-mono text-xs">ACCEPTED</code>{" "}
                registra la selección del candidato dentro de la plataforma y no
                equivale a un contrato laboral suscrito fuera del sistema.
              </li>
              <li>
                <strong>IA Explicable y No Decisional (RN-15):</strong> Las
                herramientas de asistencia de IA (Matriz Requisito/Evidencia y
                Revisor de Calidad de Oferta) tienen carácter orientativo,{" "}
                <strong>no puntúan ni asignan porcentajes a personas</strong> y
                no modifican estados ni autorizaciones.
              </li>
              <li>
                <strong>Protección de Datos (Ley N.º 787):</strong> El uso de la
                información curricular por parte de las empresas está limitado
                exclusivamente a la evaluación de la vacante publicada,
                prohibiéndose su cesión a terceros conforme a la{" "}
                <strong>Ley N.º 787 de Nicaragua</strong>.
              </li>
            </ul>
          </Seccion>
        </div>

        {/* ── Pie de página ── */}
        <footer className="mt-14 pt-6 border-t border-slate-200 text-center">
          <p className="text-xs text-slate-500 font-medium">
            © 2026 Universidad Americana (UAM) — UAM Connect • Managua,
            Nicaragua
          </p>
          <div className="flex justify-center gap-4 mt-2">
            <Link
              href="/privacidad"
              className="text-xs text-[#007680] font-medium hover:underline"
            >
              Política de Privacidad (Ley N.º 787)
            </Link>
            <Link
              href="/login"
              className="text-xs text-[#007680] font-medium hover:underline"
            >
              Iniciar Sesión
            </Link>
          </div>
        </footer>
      </article>
    </main>
  );
}

function Seccion({
  numero,
  titulo,
  children,
}: {
  numero: string;
  titulo: string;
  children: React.ReactNode;
}) {
  return (
    <section className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm">
      <h2 className="text-lg font-bold text-slate-800 mb-3 flex items-center gap-2.5">
        <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#007680]/10 text-[#007680] text-sm font-extrabold shrink-0">
          {numero}
        </span>
        {titulo}
      </h2>
      <div className="text-slate-600 text-sm leading-7">{children}</div>
    </section>
  );
}
