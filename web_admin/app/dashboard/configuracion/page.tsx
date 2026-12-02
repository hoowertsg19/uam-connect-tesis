"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  Settings,
  UserRound,
  ShieldCheck,
  BellRing,
  Save,
  Loader2,
  Eye,
  EyeOff,
  History,
  ArrowUpRight,
} from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Field,
  FieldLabel,
  FieldDescription,
  FieldGroup,
} from "@/components/ui/field";
import { Tabs, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { AdminViewSwitch } from "@/components/admin/admin-view-switch";
import { SharedReviewNotice } from "@/components/admin/shared-review-notice";
import {
  AdminPageHeader,
  AdminError,
  AdminLoading,
  errorMessage,
  useAdminQuery,
} from "@/components/admin/admin-ui";
import {
  getSettings,
  updateSettings,
  getCurrentUser,
  changeAdminPassword,
  isStrongPassword,
  type SystemSettings,
} from "@/lib/apiClient";
import { toast } from "sonner";

function NotificationSettings({ initial }: { initial: SystemSettings }) {
  const [days, setDays] = useState(String(initial.staleJobDays)),
    [weekly, setWeekly] = useState(initial.weeklyDigestEnabled),
    [saved, setSaved] = useState(initial),
    [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  const lock = useRef(false);
  const dirty =
    days !== String(saved.staleJobDays) || weekly !== saved.weeklyDigestEnabled;
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (lock.current) return;
    const count = Number(days);
    if (!Number.isInteger(count) || count < 7 || count > 180) {
      setError("Elige un número entero entre 7 y 180 días.");
      return;
    }
    lock.current = true;
    setSaving(true);
    setError("");
    try {
      const result = await updateSettings({
        staleJobDays: count,
        weeklyDigestEnabled: weekly,
      });
      setSaved(result);
      setDays(String(result.staleJobDays));
      setWeekly(result.weeklyDigestEnabled);
      toast.success("Los avisos usarán tu nueva configuración", {
        description: `Se revisarán vacantes sin movimiento desde los ${result.staleJobDays} días. El resumen semanal está ${result.weeklyDigestEnabled ? "activado" : "desactivado"}.`,
      });
    } catch (e) {
      setError(
        errorMessage(
          e,
          "No pudimos guardar los avisos. Conservamos tus cambios para que reintentes.",
        ),
      );
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle>Avisos del programa</CardTitle>
          {dirty && <Badge variant="secondary">Cambios sin guardar</Badge>}
        </div>
        <CardDescription>
          Define cuándo recordar una vacante sin movimiento y cómo recibir el
          resumen de pendientes.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          id="notification-settings"
          onSubmit={(e) => void save(e)}
          className="grid gap-7"
        >
          <Field data-invalid={!!error}>
            <FieldLabel htmlFor="stale-days">Días sin actividad</FieldLabel>
            <div className="flex max-w-xs items-center gap-3">
              <Input
                id="stale-days"
                type="number"
                min={7}
                max={180}
                required
                value={days}
                disabled={saving}
                onChange={(e) => setDays(e.target.value)}
                aria-describedby="stale-help"
                className="max-w-32"
              />
              <span className="text-sm text-muted-foreground">días</span>
            </div>
            <FieldDescription id="stale-help">
              Después de este período sin movimiento, se recuerda revisar si una
              vacante activa debe mantenerse abierta. Puedes elegir entre 7 y
              180 días.
            </FieldDescription>
          </Field>
          <Field
            orientation="horizontal"
            className="rounded-2xl border bg-muted/40 p-5"
          >
            <div className="grid flex-1 gap-2">
              <FieldLabel htmlFor="weekly-digest">
                Resumen semanal por correo
              </FieldLabel>
              <FieldDescription>
                Coordinar las revisiones es más fácil con un resumen de
                solicitudes pendientes y decisiones recientes.
              </FieldDescription>
            </div>
            <Switch
              id="weekly-digest"
              checked={weekly}
              disabled={saving}
              onCheckedChange={setWeekly}
            />
          </Field>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </form>
      </CardContent>
      <CardFooter className="flex flex-wrap justify-end gap-3">
        <Button
          type="button"
          variant="ghost"
          disabled={saving || !dirty}
          onClick={() => {
            setDays(String(saved.staleJobDays));
            setWeekly(saved.weeklyDigestEnabled);
            setError("");
          }}
        >
          Descartar cambios
        </Button>
        <Button
          type="submit"
          form="notification-settings"
          disabled={saving || !dirty}
        >
          {saving ? (
            <Loader2 className="animate-spin" />
          ) : (
            <Save data-icon="inline-start" />
          )}
          {saving ? "Guardando…" : "Guardar cambios"}
        </Button>
      </CardFooter>
    </Card>
  );
}
function PasswordSettings({ sharedReviewAccount = false }: { sharedReviewAccount?: boolean }) {
  const router = useRouter();
  const [current, setCurrent] = useState(""),
    [password, setPassword] = useState(""),
    [confirm, setConfirm] = useState(""),
    [visible, setVisible] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const lock = useRef(false);
  async function change(e: React.FormEvent) {
    e.preventDefault();
    if (lock.current) return;
    if (!isStrongPassword(password)) {
      setError(
        "Usa al menos 8 caracteres, una mayúscula, un número y un símbolo.",
      );
      return;
    }
    if (password !== confirm) {
      setError("La confirmación debe coincidir con tu nueva contraseña.");
      return;
    }
    if (password === current) {
      setError("Elige una contraseña diferente a la actual.");
      return;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await changeAdminPassword({
        currentPassword: current,
        newPassword: password,
      });
      setCurrent("");
      setPassword("");
      setConfirm("");
      toast.success("Tu contraseña cambió. Inicia sesión con la nueva.");
      router.replace("/");
    } catch (e) {
      setError(
        errorMessage(
          e,
          "No pudimos cambiar la contraseña. Revisa la actual y vuelve a intentarlo.",
        ),
      );
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>Cambiar contraseña</CardTitle>
        <CardDescription>
          Al guardar una nueva contraseña se cerrará tu sesión para proteger el
          acceso a la cuenta.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        <SharedReviewNotice visible={sharedReviewAccount} />
        <form
          id="admin-password"
          onSubmit={(e) => void change(e)}
          className="grid gap-5"
        >
          <FieldGroup>
            {[
              {
                id: "current-password",
                label: "Contraseña actual",
                value: current,
                set: setCurrent,
                auto: "current-password",
              },
              {
                id: "new-password",
                label: "Nueva contraseña",
                value: password,
                set: setPassword,
                auto: "new-password",
              },
              {
                id: "confirm-password",
                label: "Confirmar contraseña",
                value: confirm,
                set: setConfirm,
                auto: "new-password",
              },
            ].map((item) => (
              <Field key={item.id}>
                <FieldLabel htmlFor={item.id}>
                  {item.label} <span aria-hidden="true">*</span>
                </FieldLabel>
                <Input
                  id={item.id}
                  type={visible ? "text" : "password"}
                  autoComplete={item.auto}
                  value={item.value}
                  required
                  disabled={busy}
                  onChange={(e) => item.set(e.target.value)}
                />
              </Field>
            ))}
          </FieldGroup>
          <FieldDescription>
            Usa al menos 8 caracteres, una mayúscula, un número y un símbolo.
          </FieldDescription>
          <Button
            type="button"
            variant="ghost"
            className="justify-self-start"
            aria-pressed={visible}
            onClick={() => setVisible((v) => !v)}
          >
            {visible ? <EyeOff /> : <Eye />}
            {visible ? "Ocultar contraseñas" : "Mostrar contraseñas"}
          </Button>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </form>
      </CardContent>
      <CardFooter>
        <Button form="admin-password" type="submit" disabled={busy}>
          {busy ? (
            <Loader2 className="animate-spin" />
          ) : (
            <ShieldCheck data-icon="inline-start" />
          )}
          {busy ? "Actualizando…" : "Actualizar contraseña"}
        </Button>
      </CardFooter>
    </Card>
  );
}
export default function SettingsPage() {
  const [section, setSection] = useState("account");
  const settings = useAdminQuery(getSettings),
    account = useAdminQuery(getCurrentUser);
  return (
    <div className="admin-stack">
      <AdminPageHeader
        title="Configuración"
        description="Actualiza tus datos, cambia la contraseña y elige qué avisos quieres recibir."
        icon={Settings}
      />
      <Tabs value={section} onValueChange={setSection} className="gap-6">
        <AdminViewSwitch label="Secciones de configuración" value={section} tabs>
          <TabsTrigger value="account">
            <UserRound />
            Mi cuenta
          </TabsTrigger>
          <TabsTrigger value="security">
            <ShieldCheck />
            Seguridad
          </TabsTrigger>
          <TabsTrigger value="notifications">
            <BellRing />
            Avisos del programa
          </TabsTrigger>
        </AdminViewSwitch>
        <TabsContent
          value="account"
          forceMount
          className="data-[state=inactive]:hidden"
        >
          <div className="grid items-start gap-5 xl:grid-cols-[1.5fr_1fr]">
            <Card>
              <CardHeader>
                <CardTitle>Datos de tu cuenta</CardTitle>
                <CardDescription>
                  Esta información identifica al responsable del acceso
                  administrativo.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4">
                <SharedReviewNotice visible={Boolean(account.data?.sharedReviewAccount)} />
                {account.loading ? (
                  <AdminLoading rows={2} />
                ) : account.error ? (
                  <AdminError
                    message={account.error}
                    onRetry={() => void account.refresh()}
                  />
                ) : account.data ? (
                  <dl className="admin-account-details">
                    <div>
                      <dt>Nombre</dt>
                      <dd>
                        {[account.data.firstName, account.data.lastName]
                          .filter(Boolean)
                          .join(" ") || "Coordinación UAM"}
                      </dd>
                    </div>
                    <div>
                      <dt>Correo electrónico</dt>
                      <dd>{account.data.email}</dd>
                    </div>
                    <div>
                      <dt>Tipo de acceso</dt>
                      <dd>
                        <Badge variant="secondary">
                          Administrador institucional
                        </Badge>
                      </dd>
                    </div>
                  </dl>
                ) : null}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Decisiones con contexto</CardTitle>
                <CardDescription>
                  Consulta quién realizó cada revisión y cuándo ocurrió.
                </CardDescription>
              </CardHeader>
              <CardFooter>
                <Button asChild variant="outline">
                  <Link href="/dashboard/actividad">
                    <History data-icon="inline-start" />
                    Consultar actividad
                    <ArrowUpRight data-icon="inline-end" />
                  </Link>
                </Button>
              </CardFooter>
            </Card>
          </div>
        </TabsContent>
        <TabsContent
          value="security"
          forceMount
          className="max-w-3xl data-[state=inactive]:hidden"
        >
          <PasswordSettings sharedReviewAccount={Boolean(account.data?.sharedReviewAccount)} />
        </TabsContent>
        <TabsContent
          value="notifications"
          forceMount
          className="max-w-4xl data-[state=inactive]:hidden"
        >
          {settings.loading ? (
            <AdminLoading rows={3} />
          ) : settings.error ? (
            <AdminError
              message={settings.error}
              onRetry={() => void settings.refresh()}
            />
          ) : settings.data ? (
            <NotificationSettings initial={settings.data} />
          ) : null}
        </TabsContent>
      </Tabs>
      <p className="text-xs text-muted-foreground">
        UAM Connect · Gestión institucional ·{" "}
        <Link className="underline underline-offset-4" href="/privacidad">
          Privacidad del piloto
        </Link>
      </p>
    </div>
  );
}
