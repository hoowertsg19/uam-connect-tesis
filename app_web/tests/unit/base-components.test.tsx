import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { CompanySidebar } from "@/components/layout/company-sidebar";
import { InstitutionalFooter } from "@/components/layout/institutional-footer";
import { PageContainer } from "@/components/layout/page-container";
import { ParticipantSidebar } from "@/components/layout/participant-sidebar";
import { PublicHeader } from "@/components/layout/public-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

describe("Componentes base M01", () => {
  it("renderiza Button con estado loading accesible", () => {
    render(
      <Button loading variant="primary">
        Guardar
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Guardar" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
  });

  it("renderiza Input, Label, Badge, Card y Alert con asociación accesible", () => {
    render(
      <PageContainer>
        <Card>
          <CardHeader>
            <CardTitle>Perfil</CardTitle>
            <Badge variant="brand">Activo</Badge>
          </CardHeader>
          <CardContent>
            <Label htmlFor="correo-input">Correo institucional</Label>
            <Input id="correo-input" aria-invalid="true" defaultValue="ana@uamv.edu.ni" />
            <Alert variant="warning">
              <AlertTitle>Atención</AlertTitle>
              <AlertDescription>Verifica tu correo UAM.</AlertDescription>
            </Alert>
          </CardContent>
        </Card>
      </PageContainer>,
    );

    const input = screen.getByLabelText("Correo institucional");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Activo")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Verifica tu correo UAM.");
  });

  it("abre y cierra Dialog de forma accesible", () => {
    render(
      <Dialog>
        <DialogTrigger asChild>
          <Button>Abrir diálogo</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmar acción</DialogTitle>
            <DialogDescription>Descripción del diálogo.</DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Abrir diálogo" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Confirmar acción")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cerrar diálogo" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("renderiza LoadingState, EmptyState y ErrorState con reintento", () => {
    const onRetry = vi.fn();
    render(
      <div>
        <LoadingState title="Cargando vacantes..." />
        <EmptyState
          title="Sin vacantes"
          description="No hay vacantes disponibles."
        />
        <ErrorState
          title="Error de conexión"
          description="No se pudo contactar el servidor."
          onRetry={onRetry}
        />
      </div>,
    );

    expect(screen.getByLabelText("Cargando vacantes...")).toHaveAttribute(
      "role",
      "status",
    );
    expect(screen.getByText("Sin vacantes")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("renderiza layout público y sidebars de participante y empresa", () => {
    render(
      <div>
        <PublicHeader activeTrack="participant" />
        <ParticipantSidebar activeItem="home" unreadNotifications={3} />
        <CompanySidebar activeItem="vacancies" unreadNotifications={1} />
        <InstitutionalFooter />
      </div>,
    );

    expect(screen.getByRole("navigation", { name: "Navegación pública" })).toBeInTheDocument();
    expect(screen.getByLabelText("Navegación de participante")).toBeInTheDocument();
    expect(screen.getByLabelText("Navegación empresarial")).toBeInTheDocument();
    expect(screen.getByRole("contentinfo")).toHaveTextContent("Universidad Americana");
  });
});
