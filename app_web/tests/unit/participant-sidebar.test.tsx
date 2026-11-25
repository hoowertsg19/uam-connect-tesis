import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ParticipantSidebar } from "@/components/layout/participant-sidebar";

describe("Navegación de participante", () => {
  it("conserva la etiqueta visible de Notificaciones y anuncia el contador por separado", () => {
    render(<ParticipantSidebar destinations={{ notifications: "/student-notifications" }} unreadNotifications={2} />);
    const link = screen.getByRole("link", { name: /^Notificaciones$/ });
    expect(link).toHaveAccessibleDescription("2 sin leer");
    expect(link).toHaveTextContent("Notificaciones");
    expect(link).toHaveTextContent("2");
  });
});
