import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ParticipantSidebar } from "@/components/layout/participant-sidebar";

describe("Navegación de participante", () => {
  it.each([
    [0, "Notificaciones"],
    [2, "Notificaciones 2 sin leer"],
  ])("mantiene el texto visible en el nombre accesible con %i avisos", (unreadNotifications, expectedName) => {
    render(<ParticipantSidebar destinations={{ notifications: "/student-notifications" }} unreadNotifications={unreadNotifications} />);
    const link = screen.getByRole("link", { name: expectedName });
    expect(link).toHaveAccessibleName(expectedName);
    expect(link).toHaveTextContent("Notificaciones");
    if (unreadNotifications) expect(link).toHaveTextContent(expectedName.replace(" sin leer", ""));
  });
});