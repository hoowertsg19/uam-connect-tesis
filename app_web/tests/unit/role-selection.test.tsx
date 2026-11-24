import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { RoleSelectionView } from "@/features/auth";

describe("AUTH-01 — Selección de rol", () => {
  it("renderiza la identidad institucional UAM Connect y ambos espacios de acceso", () => {
    render(<RoleSelectionView />);

    expect(
      screen.getByRole("heading", { level: 1, name: "¿Cómo quieres ingresar?" }),
    ).toBeInTheDocument();

    const participantLink = screen.getByRole("link", {
      name: /Soy participante/i,
    });
    const companyLink = screen.getByRole("link", {
      name: /Soy empresa/i,
    });

    expect(participantLink).toHaveAttribute("href", "/login");
    expect(companyLink).toHaveAttribute("href", "/company-login");
  });

  it("conserva los logotipos oficiales y declara el aislamiento de sesión por pestaña", () => {
    const { container } = render(<RoleSelectionView />);

    const images = Array.from(container.querySelectorAll("img"));
    expect(images.some((img) => img.getAttribute("src") === "/assets/logos/logo_secundario.png")).toBe(
      true,
    );
    expect(images.some((img) => img.getAttribute("src") === "/assets/logos/logo.png")).toBe(
      true,
    );
    expect(
      screen.getByText(/sesión web independiente para proteger el acceso institucional/i),
    ).toBeInTheDocument();
  });

  it("no simula formularios de autenticación dentro de AUTH-01", () => {
    render(<RoleSelectionView />);

    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/contraseña/i)).not.toBeInTheDocument();
  });
});
