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
    <main className="admin-access">
      <Card className="admin-access-card">
        <CardHeader className="gap-2">
          <Image
            src="/assets/uam_panel_logo.png"
            width={220}
            height={56}
            unoptimized
            alt="UAM Connect"
            className="mb-3 h-auto max-w-[min(100%,11rem)] object-contain"
          />
          <h1>Acceso administrativo</h1>
          <p className="text-sm text-muted-foreground">Ingresa con tu cuenta del equipo de coordinación UAM.</p>
        </CardHeader>

        {/* ── Cuerpo del formulario ── */}
        <CardContent>
          <form method="post" action="/" onSubmit={handleSubmit} className="space-y-5" aria-busy={cargando} noValidate>
            {/* Campo: Correo Electrónico */}
            <div className="space-y-1.5">
              <Label
                htmlFor="email"
                className="text-sm font-medium text-slate-700"
              >
                Correo institucional
              </Label>
              <div className="relative">
                {/* Ícono de sobre */}
                <Mail
                  aria-hidden="true"
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                />
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={disabled}
                  required
                  className="pl-9"
                />
              </div>
            </div>

            {/* Campo: Contraseña */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <Label
                  htmlFor="password"
                  className="text-sm font-medium text-slate-700"
                >
                  Contraseña
                </Label>
                <Link href="/recuperar-contrasena" className="admin-access-link">
                  Recuperar contraseña
                </Link>
              </div>
              <div className="relative">
                {/* Ícono de candado */}
                <Lock
                  aria-hidden="true"
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                />
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={disabled}
                  required
                  className="pl-9"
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

            <Button
              type="submit"
              disabled={disabled}
              id="btn-iniciar-sesion"
              className="w-full"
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
                  <span>Iniciar sesión</span>
                  <LogIn size={16} aria-hidden="true" />
                </>
              )}
            </Button>
          </form>

          <footer className="mt-5 space-y-2 border-t pt-4">
            <p className="text-xs text-muted-foreground leading-tight">
              Universidad Americana (UAM) · Bolsa de trabajo
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <Link
                href="/terminos"
                className="admin-access-link"
              >
                Términos de servicio
              </Link>
              <Link
                href="/privacidad"
                className="admin-access-link"
              >
                Privacidad (Ley 787)
              </Link>
            </div>
          </footer>
        </CardContent>
      </Card>
    </main>
  );
}
