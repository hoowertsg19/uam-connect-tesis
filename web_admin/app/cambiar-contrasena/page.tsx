"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { SharedReviewNotice } from "@/components/admin/shared-review-notice";
import { getCurrentUser, changeInitialPassword, logoutAdmin, isStrongPassword, type ApiError } from "@/lib/apiClient";

export default function CambiarContrasenaPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [sharedReviewAccount, setSharedReviewAccount] = useState(false);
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
      setSharedReviewAccount(Boolean(user.sharedReviewAccount));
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
  return <main className="admin-access"><Card className="admin-access-card"><CardHeader><h1>Cambiar contraseña</h1>
    <p className="text-sm text-muted-foreground">Actualiza tu contraseña para continuar. Al guardar, vuelve a iniciar sesión.</p>
  </CardHeader><CardContent className="space-y-4">
    <SharedReviewNotice visible={sharedReviewAccount} />
    {ready ? <form onSubmit={submit} className="space-y-4">
      <div className="space-y-2"><Label htmlFor="current-password">Contraseña actual</Label><Input id="current-password" type="password" autoComplete="current-password" required disabled={busy} value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="new-password">Nueva contraseña</Label><Input id="new-password" type="password" autoComplete="new-password" minLength={8} required disabled={busy} value={newPassword} onChange={e => setNewPassword(e.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="confirm-password">Confirmar nueva contraseña</Label><Input id="confirm-password" type="password" autoComplete="new-password" required disabled={busy} value={confirmation} onChange={e => setConfirmation(e.target.value)} /></div>
      <p className="text-xs text-muted-foreground">Mínimo 8 caracteres, una mayúscula, un número y un símbolo.</p>
      <Button className="w-full" disabled={busy}>{busy ? "Guardando…" : "Guardar y volver a iniciar sesión"}</Button>
    </form> : <p role="status">{error || "Validando sesión…"}</p>}
    {ready && error && <p role="alert" className="mt-4 text-sm text-red-700">{error}</p>}
    <Button variant="outline" className="mt-4 w-full" onClick={async () => { try { await logoutAdmin(); router.replace("/"); } catch { setError("No se pudo cerrar la sesión. Intenta nuevamente."); } }}>Cerrar sesión</Button>
  </CardContent></Card></main>;
}
