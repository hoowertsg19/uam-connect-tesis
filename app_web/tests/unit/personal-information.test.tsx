import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { apiClient, ApiError } from "@/lib/api";
import { StudentProfilePage } from "@/features/participant/student-profile-page";
import { PersonalInformation } from "@/features/participant/personal-information";
import type { PersonalProfile, PersonalValues } from "@/features/participant/personal-profile-api";

const session = vi.hoisted(() => ({ user: { id: "first" }, sessionEpoch: 0 }));
vi.mock("@/features/auth/context/session-provider", () => ({ useSession: () => session }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ replace: vi.fn() }), usePathname: () => "/student-profile" }));
vi.mock("@/components/layout/participant-layout", () => ({ ParticipantLayout: ({ children }: { children: React.ReactNode }) => <main>{children}</main> }));
vi.mock("@/features/participant/student-profile-files", () => ({ ProfilePhoto: () => null, PrivateCv: () => null }));

const legacy = { id: "p", role: "ALUMNI", cif: "00001111", firstName: "Persona", lastName: "QA", major: "Pruebas",
  experienceProjects: [], skills: [], languages: [], email: "qa@example.invalid" };
const endpoint = "/profile/student/personal-information";
const values: PersonalValues = {
  originCountry: null, nationality: null, departmentCode: null, municipalityCode: null,
  identityNumber: null, passportNumber: null, maritalStatus: null, ethnicity: null, disability: null,
};
const fixture: PersonalProfile = {
  enabled: true, revision: 0, values, purposes: { ethnicity: null, disability: "Finalidad sintética para esta prueba." },
  catalogs: {
    countries: [{ code: "NI", name: "Nicaragua" }, { code: "CR", name: "Costa Rica" }],
    departments: [{ code: "55", name: "Managua", municipalities: [{ code: "5522", name: "Ciudad Sandino" }] },
      { code: "25", name: "Estelí", municipalities: [{ code: "2515", name: "Estelí" }] }],
    maritalStatuses: [{ code: "SINGLE", name: "Soltero/a" }],
  },
};
const open = () => screen.getByText("Consultar y editar información personal", { exact: true });
const label = (text: string) => screen.getByLabelText(new RegExp(`^${text}`));

beforeEach(() => {
  session.user.id = "first";
  session.sessionEpoch = 0;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it("mantiene el perfil histórico y solo solicita datos privados tras abrir el apartado", async () => {
  const get = vi.spyOn(apiClient, "get").mockResolvedValue(legacy);
  const view = render(<StudentProfilePage mode="overview" />);
  expect(await screen.findByText("00001111")).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Información personal" })).not.toBeInTheDocument();
  view.unmount();
  get.mockClear().mockResolvedValueOnce({ ...legacy, personalInformationEnabled: true }).mockResolvedValueOnce(fixture);
  render(<StudentProfilePage mode="edit" />);
  await screen.findByRole("heading", { name: "Información personal" });
  expect(get).toHaveBeenCalledTimes(1);
  await userEvent.setup().click(open());
  expect(await screen.findByLabelText(/^País de procedencia/)).toBeInTheDocument();
  expect(get).toHaveBeenLastCalledWith(endpoint, { auth: "required", signal: expect.any(AbortSignal) });
});

it("valida país, municipio y nacionalidad al guardar y envía solo cambios", async () => {
  const user = userEvent.setup();
  vi.spyOn(apiClient, "get").mockResolvedValue(fixture);
  const next = { ...values, originCountry: "NI", nationality: "CR", departmentCode: "25", municipalityCode: "2515",
    identityNumber: "0001-QA", passportNumber: "000-QA-PASS", ethnicity: { state: "DECLINED" } };
  const patch = vi.spyOn(apiClient, "patch").mockResolvedValue({ revision: 1, values: next });
  render(<PersonalInformation />);
  await user.click(open());
  const country = await screen.findByLabelText(/^País de procedencia/);
  await user.selectOptions(country, "CR");
  expect(screen.queryByLabelText(/^Pasaporte/)).not.toBeInTheDocument();
  await user.selectOptions(label("Nacionalidad declarada"), "CR");
  expect(label("Pasaporte")).toHaveAttribute("type", "password");
  await user.click(screen.getByRole("button", { name: "Guardar información" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(/indica tu pasaporte/i);
  expect(label("Pasaporte")).toHaveFocus();
  await user.type(label("Cédula de identidad"), "0001-QA");
  await user.type(label("Pasaporte"), "000-QA-PASS");
  await user.selectOptions(country, "NI");
  await user.selectOptions(label("Departamento o región"), "55");
  await user.selectOptions(label("Municipio"), "5522");
  await user.selectOptions(label("Departamento o región"), "25");
  expect(label("Municipio")).toHaveValue("5522");
  await user.click(screen.getByRole("button", { name: "Guardar información" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(/municipio del departamento/i);
  await user.selectOptions(label("Municipio"), "2515");
  await user.selectOptions(label("Etnicidad"), "DECLINED");
  expect(label("Etnicidad")).not.toHaveTextContent("Deseo declarar");
  expect(screen.getByText(/Finalidad sintética para esta prueba/)).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Guardar información" }));
  expect(await screen.findByRole("status")).toHaveTextContent("Información personal guardada.");
  expect(patch).toHaveBeenCalledWith(endpoint, { revision: 0, changes: {
    originCountry: "NI", nationality: "CR", departmentCode: "25", municipalityCode: "2515",
    identityNumber: "0001-QA", passportNumber: "000-QA-PASS", ethnicity: { state: "DECLINED" },
  } }, expect.objectContaining({ auth: "required", signal: expect.any(AbortSignal) }));
});

it("exige revisar retiradas y retiene el borrador ante un conflicto de revisión", async () => {
  const user = userEvent.setup();
  const get = vi.spyOn(apiClient, "get").mockResolvedValueOnce({ ...fixture, revision: 1,
    values: { ...values, identityNumber: "0001-QA" } }).mockResolvedValueOnce({ ...fixture, revision: 2 });
  const patch = vi.spyOn(apiClient, "patch").mockRejectedValue(new ApiError({
    kind: "http", status: 409, code: "PERSONAL_PROFILE_CONFLICT", message: "Hay una versión más reciente.",
  }));
  render(<PersonalInformation />);
  await user.click(open());
  const identity = await screen.findByLabelText(/^Cédula de identidad/);
  await user.clear(identity);
  await user.click(screen.getByRole("button", { name: "Revisar cambios" }));
  expect(patch).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Confirmar cambios" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Hay una versión más reciente.");
  expect(identity).toHaveValue("");
  expect(get).toHaveBeenCalledTimes(1);
  await user.click(screen.getByRole("button", { name: "Descartar borrador y cargar la versión vigente" }));
  await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
});

it("cancela una lectura privada al cambiar de cuenta y descarta su respuesta tardía", async () => {
  const user = userEvent.setup();
  let oldSignal: AbortSignal | undefined;
  let resolveOld: (profile: PersonalProfile) => void = () => {};
  vi.spyOn(apiClient, "get").mockImplementation((path, options) => {
    if (path === endpoint) {
      oldSignal = options?.signal ?? undefined;
      return new Promise(resolve => { resolveOld = resolve; });
    }
    return Promise.resolve({ ...legacy, personalInformationEnabled: session.user.id === "first" });
  });
  const view = render(<StudentProfilePage mode="overview" />);
  await screen.findByRole("heading", { name: "Información personal" });
  await user.click(open());
  await waitFor(() => expect(oldSignal).toBeDefined());
  session.user.id = "second";
  session.sessionEpoch++;
  view.rerender(<StudentProfilePage mode="overview" />);
  expect(oldSignal?.aborted).toBe(true);
  await act(async () => resolveOld({ ...fixture, values: { ...values, identityNumber: "0001-QA" } }));
  expect(screen.queryByLabelText(/^Cédula de identidad/)).not.toBeInTheDocument();
});
