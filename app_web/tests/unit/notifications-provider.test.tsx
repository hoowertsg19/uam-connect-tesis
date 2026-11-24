import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ParticipantNotificationsProvider, useParticipantNotifications } from "@/features/participant/notifications-provider";
import { getNotificationInbox, markAllNotificationsRead, markNotificationRead } from "@/features/participant/notifications-api";

const { current } = vi.hoisted(() => ({
  current: { user: { id: "ana", role: "STUDENT" }, status: "authenticated" },
}));
vi.mock("@/features/auth/context/session-provider", () => ({
  useOptionalSession: () => current,
}));
vi.mock("@/lib/auth/tab-session-store", () => ({
  tabSessionStore: { read: () => current.status === "authenticated" ? current.user.id : null },
}));
vi.mock("@/features/participant/notifications-api", async (original) => ({
  ...await original<typeof import("@/features/participant/notifications-api")>(),
  getNotificationInbox: vi.fn(), markNotificationRead: vi.fn(), markAllNotificationsRead: vi.fn(),
}));

const row = { id: "notice", type: "SYSTEM", message: "Mensaje de Ana", isRead: false, createdAt: null, applicationId: null, jobId: null };
const unread = { notifications: [row], unreadCount: 1 };
const read = { notifications: [{ ...row, isRead: true }], unreadCount: 0 };

function Probe() {
  const resource = useParticipantNotifications();
  if (!resource) return <p>Sin buzón</p>;
  return <>
    <p data-testid="count">{resource.inbox?.unreadCount ?? "cargando"}</p>
    <p>{resource.inbox?.notifications[0]?.message}</p>
    {resource.error && <p role="alert">{resource.error.message}</p>}
    <p role="status">{resource.notice}</p>
    <button onClick={() => void resource.read("notice")}>Leer</button>
    <button onClick={() => void resource.read()}>Leer todas</button>
    <button onClick={() => void resource.refresh()}>Actualizar</button>
  </>;
}

const tree = () => <ParticipantNotificationsProvider><Probe /></ParticipantNotificationsProvider>;

describe("Buzón compartido del participante", () => {
  beforeEach(() => {
    current.user = { id: "ana", role: "STUDENT" };
    current.status = "authenticated";
    vi.mocked(getNotificationInbox).mockReset();
    vi.mocked(markNotificationRead).mockReset();
    vi.mocked(markAllNotificationsRead).mockReset();
  });

  it("actualiza el contador con la confirmación real y bloquea doble clic", async () => {
    let complete!: () => void;
    vi.mocked(getNotificationInbox).mockResolvedValueOnce(unread).mockResolvedValueOnce(read);
    vi.mocked(markNotificationRead).mockImplementationOnce(() => new Promise((resolve) => {
      complete = () => resolve({ id: "notice", isRead: true });
    }));
    render(tree());
    await waitFor(() => expect(screen.getByTestId("count")).toHaveTextContent("1"));
    fireEvent.click(screen.getByText("Leer", { exact: true }));
    fireEvent.click(screen.getByText("Leer", { exact: true }));
    expect(screen.getByTestId("count")).toHaveTextContent("1");
    expect(markNotificationRead).toHaveBeenCalledTimes(1);
    await act(async () => complete());
    await waitFor(() => expect(screen.getByTestId("count")).toHaveTextContent("0"));
  });

  it("reconcilia una respuesta perdida sin repetir la escritura", async () => {
    vi.mocked(getNotificationInbox).mockResolvedValueOnce(unread).mockResolvedValueOnce(read);
    vi.mocked(markNotificationRead).mockRejectedValueOnce(new TypeError("Respuesta perdida"));
    render(tree());
    await screen.findByText("Mensaje de Ana");
    fireEvent.click(screen.getByText("Leer", { exact: true }));
    await waitFor(() => expect(screen.getByTestId("count")).toHaveTextContent("0"));
    expect(markNotificationRead).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status")).toHaveTextContent("Lectura actualizada.");
  });

  it("recupera un fallo de consulta después de marcar todas mediante una lectura", async () => {
    vi.mocked(getNotificationInbox).mockResolvedValueOnce(unread)
      .mockRejectedValueOnce(new TypeError("Sin conexión")).mockResolvedValueOnce(read);
    vi.mocked(markAllNotificationsRead).mockResolvedValueOnce({ updatedCount: 1 });
    render(tree());
    await screen.findByText("Mensaje de Ana");
    fireEvent.click(screen.getByText("Leer todas"));
    await screen.findByRole("alert");
    fireEvent.click(screen.getByText("Actualizar"));
    await waitFor(() => expect(screen.getByTestId("count")).toHaveTextContent("0"));
    expect(markAllNotificationsRead).toHaveBeenCalledTimes(1);
  });

  it("descarta una respuesta tardía al cambiar de participante y elimina el buzón al cerrar sesión", async () => {
    let oldResponse!: (value: typeof unread) => void;
    vi.mocked(getNotificationInbox).mockImplementationOnce(() => new Promise((resolve) => { oldResponse = resolve; }));
    const view = render(tree());
    await waitFor(() => expect(getNotificationInbox).toHaveBeenCalledTimes(1));
    vi.mocked(getNotificationInbox).mockResolvedValueOnce({
      notifications: [{ ...row, message: "Mensaje de Luis" }], unreadCount: 1,
    });
    current.user = { id: "luis", role: "ALUMNI" };
    view.rerender(tree());
    await screen.findByText("Mensaje de Luis");
    await act(async () => oldResponse(unread));
    expect(screen.queryByText("Mensaje de Ana")).toBeNull();
    current.status = "unauthenticated";
    view.rerender(tree());
    expect(screen.getByText("Sin buzón")).toBeVisible();
    expect(screen.queryByText("Mensaje de Luis")).toBeNull();
  });

  it("omite el buzón de participante para una cuenta de empresa", () => {
    current.user = { id: "company", role: "COMPANY" };
    render(tree());
    expect(screen.getByText("Sin buzón")).toBeVisible();
    expect(getNotificationInbox).not.toHaveBeenCalled();
  });
});
