"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { SharedReviewNotice } from "@/components/admin/shared-review-notice";
import {
  forgotPassword,
  verifyPasswordOtp,
  resetPassword,
  getPublicPrivacyPolicy,
  getStoredAdminUser,
  isStrongPassword,
  type ApiError,
} from "@/lib/apiClient";

const subscribeStoredUser = () => () => {};

export default function RecuperarContrasenaPage() {
  const router = useRouter();
  const [step, setStep] = useState<"EMAIL" | "OTP" | "PASSWORD">("EMAIL");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pilotNotice, setPilotNotice] = useState(false);
  const storedSharedAccount = useSyncExternalStore(
    subscribeStoredUser,
    () => Boolean(getStoredAdminUser()?.sharedReviewAccount),
    () => false,
  );
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    void getPublicPrivacyPolicy(controller.signal)
      .then((policy) => {
        if (active && policy.status === "academic-pilot") {
          setPilotNotice(true);
        }
      })
      .catch(() => {
        // Silencioso: no altera el flujo si el aviso no puede consultarse aún.
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, []);
  const sharedNoticeVisible = storedSharedAccount || pilotNotice;
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    if (!email.trim()) { setError("El correo es obligatorio."); return; }
    if (step === "PASSWORD" && (!isStrongPassword(password) || password !== confirmation)) {
      setError("Las contraseñas deben coincidir y contener al menos 8 caracteres, mayúscula, número y símbolo."); return;
    }
    setBusy(true);
    try {
      if (step === "EMAIL") {
        await forgotPassword({ email: email.trim() });
        setNotice("Si el correo corresponde a una cuenta con buzón habilitado, recibirás un código de recuperación.");
        setStep("OTP");
      } else if (step === "OTP") {
        await verifyPasswordOtp({ email: email.trim(), otp: otp.trim() });
        setNotice("Código verificado. Defina su nueva contraseña.");
        setStep("PASSWORD");
      } else {
        await resetPassword({ email: email.trim(), token: otp.trim(), newPassword: password });
        router.replace("/?password=updated");
      }
    } catch (failure) { setError((failure as ApiError)?.error || "No se pudo completar la solicitud. Reintente."); }
    finally { setBusy(false); }
  };
  return <main className="admin-access">
    <Card className="admin-access-card"><CardHeader><h1>Recuperar contraseña</h1>
      <p className="text-sm text-muted-foreground">Solicita un código de un solo uso al correo de tu cuenta.</p>
    </CardHeader><CardContent className="space-y-4">
      <SharedReviewNotice visible={sharedNoticeVisible} />
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2"><Label htmlFor="recovery-email">Correo de la cuenta</Label><Input id="recovery-email" type="email" autoComplete="email" required value={email} disabled={busy || step !== "EMAIL"} onChange={e => setEmail(e.target.value)} /></div>
        {step === "OTP" && <div className="space-y-2"><Label htmlFor="recovery-otp">Código recibido por correo</Label><Input id="recovery-otp" required autoComplete="one-time-code" inputMode="numeric" value={otp} onChange={e => setOtp(e.target.value)} disabled={busy} /></div>}
        {step === "PASSWORD" && <><div className="space-y-2"><Label htmlFor="new-password">Nueva contraseña</Label><Input id="new-password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={e => setPassword(e.target.value)} disabled={busy} /></div><div className="space-y-2"><Label htmlFor="confirm-password">Confirmar nueva contraseña</Label><Input id="confirm-password" type="password" autoComplete="new-password" required value={confirmation} onChange={e => setConfirmation(e.target.value)} disabled={busy} /></div><p className="text-xs text-muted-foreground">Mínimo 8 caracteres, una mayúscula, un número y un símbolo.</p></>}
        {notice && <p role="status" className="text-sm text-[#007a86]">{notice}</p>}{error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <Button className="w-full" disabled={busy}>{busy ? "Procesando…" : step === "EMAIL" ? "Enviar código" : step === "OTP" ? "Verificar código" : "Guardar contraseña"}</Button>
        {step !== "EMAIL" && <Button type="button" variant="outline" className="w-full" disabled={busy} onClick={() => { setStep("EMAIL"); setOtp(""); setPassword(""); setConfirmation(""); setNotice(""); setError(""); }}>Cambiar correo o solicitar otro código</Button>}
      </form><Link href="/" className="admin-access-link mt-5 inline-block">Volver al inicio de sesión</Link>
    </CardContent></Card>
  </main>;
}
