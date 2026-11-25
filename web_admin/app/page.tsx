"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Mail, Lock, LogIn, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  loginAdmin,
  logoutAdmin,
  adminDestination,
  type ApiError,
} from "@/lib/apiClient";

const subscribeHydration = () => () => {};

/**
 * Página de Login - Panel de Administración Académica UAM
 * Conectada al endpoint POST /api/auth/login del backend.
 */
export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isHydrated = useSyncExternalStore(subscribeHydration, () => true, () => false);
  const submitting = useRef(false);
  const disabled = !isHydrated || cargando;

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!isHydrated || submitting.current) return;
    submitting.current = true;
    setError(null);
    setCargando(true);
    let navigating = false;

    try {
      const result = await loginAdmin({ email, password });

      // Solo admins pueden entrar al panel
      if (
        adminDestination({
          ...result.user,
          mustChangePassword: result.mustChangePassword,
        }) === "/"
      ) {
        setError("Este panel es exclusivo para administradores de la UAM.");
        // Limpiar token guardado por error
        await logoutAdmin();
        return;
      }

      // Renovar la contraseña administrativa cuando lo exige el servidor.
      if (
        adminDestination({
          ...result.user,
          mustChangePassword: result.mustChangePassword,
        }) === "/cambiar-contrasena"
      ) {
        router.replace("/cambiar-contrasena");
        navigating = true;
        return;
      }

      router.replace("/dashboard");
      navigating = true;
    } catch (err: unknown) {
      const apiErr = err as ApiError;
      setError(
        apiErr.error ??
          "Error al conectar con el servidor. Verifica tu conexión.",
      );
    } finally {
      if (!navigating) {
        submitting.current = false;
        setCargando(false);
      }
    }
  };

  return (
    /*
     * Contenedor principal con fondo degradado institucional suave.
     * Centra verticalmente la tarjeta en toda la pantalla.
     */
    <main
      className="min-h-screen flex flex-col items-center justify-center px-4"
      style={{
        background:
          "radial-gradient(ellipse at 20% 50%, #c8dfe2 0%, #dde8ea 30%, #e8eef0 55%, #ede8e2 80%, #e2ddd8 100%)",
      }}
    >
      {/* ── Tarjeta principal ── */}
      <Card className="w-full max-w-sm bg-white rounded-2xl shadow-xl shadow-slate-200/70 border-0">
        {/* ── Cabecera: Logo + Subtítulo ── */}
        <CardHeader className="flex flex-col items-center pt-8 pb-2 gap-2">
          <Image
            src="/assets/uam_panel_logo.png"
            width={220}
            height={56}
            unoptimized
            alt="UAM Panel Administrador"
            className="h-14 mx-auto object-contain"
          />
          <h1 className="text-xs text-slate-600 text-center mt-1 tracking-wide">
            Panel de Administración Académica
          </h1>
        </CardHeader>

        {/* ── Cuerpo del formulario ── */}
        <CardContent className="px-7 pb-7 pt-4">
          <form method="post" action="/" onSubmit={handleSubmit} className="space-y-5" aria-busy={cargando} noValidate>
            {/* Campo: Correo Electrónico */}
            <div className="space-y-1.5">
              <Label
                htmlFor="email"
                className="text-sm font-medium text-slate-700"
              >
                Correo Electrónico
              </Label>
              <div className="relative">
                {/* Ícono de sobre */}
                <Mail
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                />
                <Input
                  id="email"
                  type="email"
                  placeholder="Correo institucional"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={disabled}
                  required
                  className="pl-9 bg-slate-100 border-0 focus-visible:ring-2 focus-visible:ring-[#0099a8]/50 text-slate-700 placeholder:text-slate-600 rounded-lg h-10"
                />
              </div>
            </div>

            {/* Campo: Contraseña */}
            <div className="space-y-1.5">
              {/* Label inline con enlace "¿Olvidó su contraseña?" */}
              <div className="flex items-center justify-between">
                <Label
                  htmlFor="password"
                  className="text-sm font-medium text-slate-700"
                >
                  Contraseña
                </Label>
                <a
                  href="/recuperar-contrasena"
                  className="text-xs text-[#007680] hover:text-[#007a86] hover:underline transition-colors"
                >
                  ¿Olvidó su contraseña?
                </a>
              </div>
              <div className="relative">
                {/* Ícono de candado */}
                <Lock
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                />
                <Input
                  id="password"
                  type="password"
                  placeholder="••••••••"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={disabled}
                  required
                  className="pl-9 bg-slate-100 border-0 focus-visible:ring-2 focus-visible:ring-[#0099a8]/50 text-slate-700 rounded-lg h-10"
                />
              </div>
            </div>



            {/* ── Alerta de error del backend ── */}
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 px-3 py-2.5 text-sm text-red-700"
              >
                <AlertCircle
                  size={15}
                  className="shrink-0 mt-0.5 text-red-500"
                />
                <span>{error}</span>
              </div>
            )}

            {/* Botón principal: Iniciar Sesión */}
            <Button
              type="submit"
              disabled={disabled}
              id="btn-iniciar-sesion"
              className="
                w-full h-11 rounded-xl font-semibold text-sm text-white
                bg-[#007680] hover:bg-[#007a86]
                active:scale-[0.98] transition-all duration-200
                shadow-md shadow-[#0099a8]/30
                disabled:opacity-70 disabled:cursor-not-allowed
                flex items-center justify-center gap-2
              "
            >
              {cargando ? (
                /* Spinner de carga accesible */
                <>
                  <svg
                    className="animate-spin h-4 w-4 text-white"
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8v8H4z"
                    />
                  </svg>
                  <span>Verificando...</span>
                </>
              ) : (
                <>
                  <span>Iniciar Sesión</span>
                  <LogIn size={16} aria-hidden="true" />
                </>
              )}
            </Button>
          </form>

          {/* ── Separador sutil ── */}
          <div className="border-t border-slate-100 my-5" />

          {/* ── Footer interno de la tarjeta ── */}
          <div className="text-center space-y-2">
            <p className="text-xs text-muted-foreground leading-tight">
              © 2026 Universidad Americana (UAM)
              <br />
              Bolsa de Trabajo • Protección de Datos Ley N.º 787
            </p>
            <div className="flex items-center justify-center gap-3 pt-0.5">
              <Link
                href="/terminos"
                className="text-xs text-[#007680] hover:text-[#007a86] hover:underline transition-colors font-medium"
              >
                Términos de Servicio
              </Link>
              <Link
                href="/privacidad"
                className="text-xs text-[#007680] hover:text-[#007a86] hover:underline transition-colors font-medium"
              >
                Política de Privacidad (Ley 787)
              </Link>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ── Texto exterior debajo de la tarjeta ── */}
      <p className="mt-6 text-xs text-slate-500 italic text-center max-w-xs px-4">
        &ldquo;Facilitando el vínculo entre el talento académico y el mundo
        profesional.&rdquo;
      </p>
    </main>
  );
}
