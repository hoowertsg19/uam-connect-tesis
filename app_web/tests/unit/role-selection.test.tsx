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
      name: /Participante UAM/i,
    });
    const companyLink = screen.getByRole("link", {
      name: /^Empresa/i,
    });

    expect(participantLink).toHaveAttribute("href", "/login");
    expect(companyLink).toHaveAttribute("href", "/company-login");
  });

  it("muestra el logotipo y la ilustración del campus y declara el aislamiento por pestaña", () => {
    const { container } = render(<RoleSelectionView />);

    const images = Array.from(container.querySelectorAll("img"));
    const homeLink = screen.getByRole("link", { name: "Volver al inicio" });
    expect(homeLink).toHaveAttribute("href", "/");
    expect(homeLink.querySelector("img")).toHaveAttribute("src", "/assets/logos/uamconnect.png");
    expect(images.some((img) => decodeURIComponent(img.getAttribute("src") ?? "").includes("/assets/logos/edifico_m.png"))).toBe(
      true,
    );
    expect(
      screen.getByText(/Cada pestaña mantiene una sesión independiente/i),
    ).toBeInTheDocument();
  });

  it("no simula formularios de autenticación dentro de AUTH-01", () => {
    render(<RoleSelectionView />);

    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/contraseña/i)).not.toBeInTheDocument();
  });
});
