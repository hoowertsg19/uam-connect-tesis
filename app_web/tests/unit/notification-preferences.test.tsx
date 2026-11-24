import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { ParticipantSettingsPage } from "@/features/participant/settings-page";
import { getNotificationPreferences, saveNotificationPreferences } from "@/features/participant/notifications-api";

vi.mock("@/components/layout/participant-layout", () => ({
  ParticipantLayout: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));
vi.mock("@/features/auth/context/session-provider", () => ({
  useSession: () => ({ user: { id: "owner", role: "STUDENT" } }),
}));
vi.mock("@/features/participant/notifications-api", async (original) => ({
  ...await original<typeof import("@/features/participant/notifications-api")>(),
  getNotificationPreferences: vi.fn(), saveNotificationPreferences: vi.fn(),
}));

const initial = { applicationUpdates: true, applicationEmail: true };
const saved = { applicationUpdates: true, applicationEmail: false };
const checkbox = () => screen.getByRole("checkbox", { name: "Actualizaciones de mis postulaciones por correo" });

describe("Preferencias reales del participante", () => {
  beforeEach(() => {
    vi.mocked(getNotificationPreferences).mockReset();
    vi.mocked(saveNotificationPreferences).mockReset();
  });

  it("guarda solo la opción cambiada y mantiene el resto de los canales", async () => {
    vi.mocked(getNotificationPreferences).mockResolvedValueOnce(initial);
    vi.mocked(saveNotificationPreferences).mockResolvedValueOnce(saved);
    render(<ParticipantSettingsPage mode="notifications" />);
    await screen.findByRole("checkbox", { name: "Actualizaciones de mis postulaciones por correo" });
    fireEvent.click(checkbox());
    fireEvent.click(screen.getByRole("button", { name: "Guardar preferencias" }));
    await screen.findByText("Preferencias guardadas. Se aplicarán a los próximos avisos.");
    expect(saveNotificationPreferences).toHaveBeenCalledWith({ applicationEmail: false }, expect.any(AbortSignal));
    expect(screen.getByRole("checkbox", { name: "Actualizaciones de mis postulaciones en el buzón" })).toBeChecked();
  });

  it("confirma la persistencia al perder la respuesta del guardado", async () => {
    vi.mocked(getNotificationPreferences).mockResolvedValueOnce(initial).mockResolvedValueOnce(saved);
    vi.mocked(saveNotificationPreferences).mockRejectedValueOnce(new TypeError("Respuesta perdida"));
    render(<ParticipantSettingsPage mode="notifications" />);
    await screen.findByRole("checkbox", { name: "Actualizaciones de mis postulaciones por correo" });
    fireEvent.click(checkbox());
    fireEvent.click(screen.getByRole("button", { name: "Guardar preferencias" }));
    await screen.findByText("Preferencias guardadas. Se aplicarán a los próximos avisos.");
    expect(saveNotificationPreferences).toHaveBeenCalledTimes(1);
    expect(getNotificationPreferences).toHaveBeenCalledTimes(2);
    expect(checkbox()).not.toBeChecked();
  });

  it("recupera un guardado parcial mostrando las opciones realmente persistidas", async () => {
    vi.mocked(getNotificationPreferences).mockResolvedValueOnce(initial).mockResolvedValueOnce({
      applicationUpdates: false, applicationEmail: true,
    });
    vi.mocked(saveNotificationPreferences).mockRejectedValueOnce(new TypeError("Sin respuesta"));
    render(<ParticipantSettingsPage mode="notifications" />);
    await screen.findByRole("checkbox", { name: "Actualizaciones de mis postulaciones por correo" });
    fireEvent.click(checkbox());
    fireEvent.click(screen.getByRole("checkbox", { name: "Actualizaciones de mis postulaciones en el buzón" }));
    fireEvent.click(screen.getByRole("button", { name: "Guardar preferencias" }));
    await screen.findByText("Se recuperaron las preferencias guardadas. Revisa las opciones antes de volver a guardar.");
    expect(checkbox()).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Actualizaciones de mis postulaciones en el buzón" })).not.toBeChecked();
    expect(saveNotificationPreferences).toHaveBeenCalledTimes(1);
  });

  it("ante un resultado desconocido, vuelve a consultar antes de permitir otra escritura", async () => {
    vi.mocked(getNotificationPreferences).mockResolvedValueOnce(initial)
      .mockRejectedValueOnce(new TypeError("Sin conexión")).mockResolvedValueOnce(saved);
    vi.mocked(saveNotificationPreferences).mockRejectedValueOnce(new TypeError("Sin respuesta"));
    render(<ParticipantSettingsPage mode="notifications" />);
    await screen.findByRole("checkbox", { name: "Actualizaciones de mis postulaciones por correo" });
    fireEvent.click(checkbox());
    fireEvent.click(screen.getByRole("button", { name: "Guardar preferencias" }));
    await screen.findByRole("alert");
    await waitFor(() => expect(checkbox()).toBeDisabled());
    fireEvent.click(screen.getByRole("button", { name: "Consultar preferencias guardadas" }));
    await screen.findByText("Preferencias guardadas. Se aplicarán a los próximos avisos.");
    expect(saveNotificationPreferences).toHaveBeenCalledTimes(1);
    expect(getNotificationPreferences).toHaveBeenCalledTimes(3);
    expect(checkbox()).not.toBeChecked();
  });
});
