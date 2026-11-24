import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient, ApiError } from "@/lib/api";
import { AcademicEnrollments } from "@/features/participant/academic-enrollments";
import { AcademicSelectionProvider, useAcademicSelection } from "@/features/participant/academic-selection";
import { StudentProfilePage } from "@/features/participant/student-profile-page";

const session = vi.hoisted(() => ({ user: { id: "account-a" }, sessionEpoch: 0 }));
vi.mock("@/features/auth/context/session-provider", () => ({ useSession: () => session }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ replace: vi.fn() }),
  usePathname: () => "/student-profile",
}));
vi.mock("@/components/layout/participant-layout", () => ({
  ParticipantLayout: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));
vi.mock("@/features/participant/student-profile-files", () => ({
  ProfilePhoto: () => null, PrivateCv: () => null,
}));

const verification = { rosterVersionId: "roster-test", rosterActivatedAt: "2026-11-20T14:00:00.000Z" };
const records = [
  { id: "enroll-1", programCode: "TEST-A", programName: "Sistemas", academicStatus: "ALUMNI", verification },
  { id: "enroll-2", programCode: "TEST-B", programName: "Administración", academicStatus: "ACTIVE", verification },
];
const profile = {
  id: "profile", role: "ALUMNI", cif: "00112233", firstName: "Prueba", lastName: "Sintética",
  major: "Carrera anterior", email: "test@example.invalid", experienceProjects: [], skills: [], languages: [],
};

function SelectionProbe() {
  return <output aria-label="Selección actual">{useAcademicSelection().enrollmentId ?? "sin selección"}</output>;
}
function Fixture({ show = true }: { show?: boolean }) {
  return <AcademicSelectionProvider>
    {show && <AcademicEnrollments />}
    <SelectionProbe />
  </AcademicSelectionProvider>;
}

describe("T05 · formación académica en Next.js", () => {
  beforeEach(() => {
    session.user.id = "account-a";
    session.sessionEpoch = 0;
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("mantiene el perfil legado y evita la consulta cuando la capacidad está apagada", async () => {
    const get = vi.spyOn(apiClient, "get").mockResolvedValue(profile);
    render(<StudentProfilePage mode="overview" />);
    expect(await screen.findByText("00112233")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Formación académica" })).not.toBeInTheDocument();
    expect(get).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledWith("/profile/student", expect.anything());
  });

  it("muestra estados, código y verificación en el perfil existente cuando está habilitada", async () => {
    const get = vi.spyOn(apiClient, "get")
      .mockResolvedValueOnce({ ...profile, academicEnrollmentsEnabled: true })
      .mockResolvedValueOnce({ status: "VERIFIED", enrollments: [records[0]] });
    render(<AcademicSelectionProvider><StudentProfilePage mode="overview" /></AcademicSelectionProvider>);
    expect(await screen.findByRole("radio", { name: /Sistemas.*TEST-A.*Egresado.*Padrón verificado/ })).toBeInTheDocument();
    expect(get).toHaveBeenLastCalledWith("/profile/student/academic-enrollments",
      expect.objectContaining({ auth: "required", signal: expect.any(AbortSignal) }));
  });

  it("elige el ID, conserva el contexto al navegar y lo descarta al cambiar de sesión", async () => {
    const user = userEvent.setup();
    vi.spyOn(apiClient, "get").mockResolvedValue({ status: "VERIFIED", enrollments: records });
    const view = render(<Fixture />);
    const first = await screen.findByRole("radio", { name: /Sistemas.*Egresado/ });
    expect(first).not.toBeChecked();
    await user.click(first);
    expect(screen.getByLabelText("Selección actual")).toHaveTextContent("enroll-1");
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("radio", { name: /Administración.*Estudiante activo/ })).toBeChecked();
    expect(screen.getByLabelText("Selección actual")).toHaveTextContent("enroll-2");
    view.rerender(<Fixture show={false} />);
    view.rerender(<Fixture />);
    expect(await screen.findByRole("radio", { name: /Administración/ })).toBeChecked();
    session.sessionEpoch += 1;
    view.rerender(<Fixture show={false} />);
    expect(screen.getByLabelText("Selección actual")).toHaveTextContent("sin selección");
  });

  it.each([
    ["EMPTY", /no tienes carreras verificadas/],
    ["PENDING_RECONCILIATION", /pendiente de conciliación/],
  ])("distingue %s sin ofrecer selección", async (status, label) => {
    vi.spyOn(apiClient, "get").mockResolvedValue({ status, enrollments: [] });
    render(<Fixture />);
    expect(await screen.findByText(label)).toBeInTheDocument();
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
  });

  it("avisa de error y permite reintentar", async () => {
    vi.spyOn(apiClient, "get")
      .mockRejectedValueOnce(new ApiError({ kind: "network", message: "Conexión interrumpida." }))
      .mockResolvedValueOnce({ status: "VERIFIED", enrollments: [records[0]] });
    render(<Fixture />);
    expect(await screen.findByText("Conexión interrumpida.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("radio", { name: /Sistemas/ })).toBeInTheDocument();
  });
});
