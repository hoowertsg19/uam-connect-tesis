"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentUser, changeInitialPassword, logoutAdmin, isStrongPassword, type ApiError } from "@/lib/apiClient";

export default function CambiarContrasenaPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    void getCurrentUser().then(async user => {
      if (!active) return;
      if (user.role !== "ADMIN") { await logoutAdmin(); router.replace("/"); return; }
      setReady(true);
    }).catch(failure => { if (active) { setError(failure?.error || "No se pudo validar la sesión."); if (failure?.statusCode === 401) router.replace("/"); } });
    return () => { active = false; };
  }, [router]);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setError("");
    if (!isStrongPassword(newPassword) || newPassword !== confirmation) { setError("Las contraseñas deben coincidir y cumplir los requisitos indicados."); return; }
    setBusy(true);
    try { await changeInitialPassword({ currentPassword, newPassword }); router.replace("/?password=updated"); }
    catch (failure) { setError((failure as ApiError)?.error || "No se pudo cambiar la contraseña."); }
    finally { setBusy(false); }
  };
  return <main className="min-h-dvh flex items-center justify-center bg-slate-50 p-4"><Card className="w-full max-w-md"><CardHeader><CardTitle>Cambiar contraseña</CardTitle></CardHeader><CardContent>
    <p className="mb-4 text-sm text-muted-foreground">Renueve su contraseña para continuar. Al guardar deberá iniciar sesión nuevamente.</p>
    {ready ? <form onSubmit={submit} className="space-y-4">
      <div className="space-y-2"><Label htmlFor="current-password">Contraseña actual</Label><Input id="current-password" type="password" autoComplete="current-password" required disabled={busy} value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="new-password">Nueva contraseña</Label><Input id="new-password" type="password" autoComplete="new-password" minLength={8} required disabled={busy} value={newPassword} onChange={e => setNewPassword(e.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="confirm-password">Confirmar nueva contraseña</Label><Input id="confirm-password" type="password" autoComplete="new-password" required disabled={busy} value={confirmation} onChange={e => setConfirmation(e.target.value)} /></div>
      <p className="text-xs text-muted-foreground">Mínimo 8 caracteres, una mayúscula, un número y un símbolo.</p>
      <Button className="w-full bg-[#007680] hover:bg-[#007a86]" disabled={busy}>{busy ? "Guardando…" : "Guardar y volver a iniciar sesión"}</Button>
    </form> : <p role="status">{error || "Validando sesión…"}</p>}
    {ready && error && <p role="alert" className="mt-4 text-sm text-red-700">{error}</p>}
    <Button variant="outline" className="mt-4 w-full" onClick={async () => { try { await logoutAdmin(); router.replace("/"); } catch { setError("No se pudo cerrar la sesión. Intenta nuevamente."); } }}>Cerrar sesión</Button>
  </CardContent></Card></main>;
}
