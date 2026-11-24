import { describe, expect, it } from "vitest";

import {
  createEmptyVacancyForm,
  fromJobApiDto,
  isDraftDeletable,
  isJobEditable,
  serializeVacancyPayload,
  validateArchiveReason,
  validateVacancyForSubmission,
} from "@/features/company";

function buildValidForm() {
  return {
    ...createEmptyVacancyForm(),
    title: "Ingeniero de Software Junior",
    description: "Desarrollo de aplicaciones web en React y Next.js con buenas prácticas.",
    requirements: "Conocimiento de TypeScript, Git y pruebas unitarias.",
    sector: "Tecnología",
    opportunityType: "VACANCY" as const,
    targetCareers: ["Ingeniería en Sistemas de Información"],
    location: "Managua",
    modality: "HYBRID" as const,
    offersSalary: true,
    salaryMin: 800,
    salaryMax: 1200,
    slotsAvailable: 2,
    applicationLimit: 20,
    schedule: "Lunes a viernes, 8:00 a.m. - 5:00 p.m.",
    contactDetails: "talento@empresa.com",
    benefitsConditions: "Seguro médico privado y capacitación continua.",
    applicationDeadline: "2027-06-15",
  };
}

describe("M06 — Validaciones y serialización de vacantes (RN-10 / RN-12)", () => {
  it("marca los valores históricos que el servidor rechaza en RN-10", () => {
    const errors = validateVacancyForSubmission({
      ...createEmptyVacancyForm(),
      schedule: "No definido",
      contactDetails: "No especificado",
      benefitsConditions: " no definida ",
    });
    expect(errors).toMatchObject({
      schedule: expect.any(String),
      contactDetails: expect.any(String),
      benefitsConditions: expect.any(String),
    });
  });

  it("acepta una vacante completa y valida los límites de cupos y postulaciones", () => {
    const base = buildValidForm();
    const fixedNow = new Date("2026-11-18T12:00:00Z");

    expect(validateVacancyForSubmission(base, fixedNow)).toEqual({});
    expect(
      validateVacancyForSubmission({ ...base, slotsAvailable: 1, applicationLimit: 1 }, fixedNow),
    ).toEqual({});
    expect(
      validateVacancyForSubmission({ ...base, slotsAvailable: 100, applicationLimit: 500 }, fixedNow),
    ).toEqual({});

    expect(
      validateVacancyForSubmission({ ...base, slotsAvailable: 0 }, fixedNow).slotsAvailable,
    ).toBeTruthy();
    expect(
      validateVacancyForSubmission({ ...base, slotsAvailable: 101 }, fixedNow).slotsAvailable,
    ).toBeTruthy();
    expect(
      validateVacancyForSubmission({ ...base, slotsAvailable: 5, applicationLimit: 4 }, fixedNow)
        .applicationLimit,
    ).toBeTruthy();
    expect(
      validateVacancyForSubmission({ ...base, slotsAvailable: 5, applicationLimit: 501 }, fixedNow)
        .applicationLimit,
    ).toBeTruthy();
  });

  it("exige ubicación solo cuando la modalidad no es REMOTE y limpia salario si offersSalary es false", () => {
    const fixedNow = new Date("2026-11-18T12:00:00Z");
    const onsiteNoLocation = { ...buildValidForm(), modality: "ON_SITE" as const, location: "" };
    expect(validateVacancyForSubmission(onsiteNoLocation, fixedNow).location).toBeTruthy();

    const remoteNoLocation = {
      ...buildValidForm(),
      modality: "REMOTE" as const,
      location: "",
      offersSalary: false,
      salaryMin: 900,
      salaryMax: 1500,
      salaryRange: "USD 900 - 1500",
    };
    expect(validateVacancyForSubmission(remoteNoLocation, fixedNow)).toEqual({});

    const payload = serializeVacancyPayload(remoteNoLocation);
    expect(payload.location).toBeNull();
    expect(serializeVacancyPayload({ ...remoteNoLocation, requirements: " " }).requirements).toBeNull();
    expect(payload.offersSalary).toBe(false);
    expect(payload.salaryMin).toBeNull();
    expect(payload.salaryMax).toBeNull();
    expect(payload.salaryRange).toBeNull();
  });

  it("rechaza valores no finitos en salario (NaN, Infinity, -Infinity) y rollover de fechas civiles inválidas", () => {
    const base = buildValidForm();
    const fixedClock = new Date("2028-01-15T12:00:00Z");

    expect(
      validateVacancyForSubmission({ ...base, offersSalary: true, salaryMin: Number.NaN, salaryMax: 1000 }, fixedClock)
        .salaryMin,
    ).toBeTruthy();
    expect(
      validateVacancyForSubmission({ ...base, offersSalary: true, salaryMin: 500, salaryMax: Number.POSITIVE_INFINITY }, fixedClock)
        .salaryMin,
    ).toBeTruthy();
    expect(
      validateVacancyForSubmission({ ...base, offersSalary: true, salaryMin: Number.NEGATIVE_INFINITY, salaryMax: 500 }, fixedClock)
        .salaryMin,
    ).toBeTruthy();
    expect(
      validateVacancyForSubmission({ ...base, offersSalary: true, salaryMin: 0, salaryMax: 50000, applicationDeadline: "2028-02-29" }, fixedClock),
    ).toEqual({});

    expect(
      validateVacancyForSubmission({ ...base, applicationDeadline: "2028-02-30" }, fixedClock)
        .applicationDeadline,
    ).toBeTruthy();
    expect(
      validateVacancyForSubmission({ ...base, applicationDeadline: "2028-04-31" }, fixedClock)
        .applicationDeadline,
    ).toBeTruthy();
    expect(
      validateVacancyForSubmission({ ...base, applicationDeadline: "2029-02-29" }, fixedClock)
        .applicationDeadline,
    ).toBeTruthy();
    expect(
      validateVacancyForSubmission({ ...base, applicationDeadline: "2028-01-15" }, fixedClock)
        .applicationDeadline,
    ).toBeTruthy();
    expect(
      validateVacancyForSubmission({ ...base, applicationDeadline: "2028-01-14" }, fixedClock)
        .applicationDeadline,
    ).toBeTruthy();
    expect(
      validateVacancyForSubmission({ ...base, applicationDeadline: "2028-01-16" }, fixedClock)
        .applicationDeadline,
    ).toBeUndefined();
    expect(
      validateVacancyForSubmission({ ...base, applicationDeadline: "2028-02-29" }, fixedClock)
        .applicationDeadline,
    ).toBeUndefined();
  });

  it("valida motivo de archivo mínimo de 5 caracteres y reglas de edición/borrado RN-12", () => {
    expect(validateArchiveReason("1234")).toBeTruthy();
    expect(validateArchiveReason("  1234  ")).toBeTruthy();
    expect(validateArchiveReason("12345")).toBeNull();

    expect(isJobEditable("DRAFT")).toBe(true);
    expect(isJobEditable("REJECTED")).toBe(true);
    expect(isJobEditable("PAUSED")).toBe(true);
    expect(isJobEditable("PENDING_APPROVAL")).toBe(false);
    expect(isJobEditable("OPEN")).toBe(false);
    expect(isJobEditable("CLOSED")).toBe(false);
    expect(isJobEditable("ARCHIVED")).toBe(false);

    const draft = fromJobApiDto({
      id: "job-1",
      title: "Borrador",
      status: "DRAFT",
      currentVersionId: null,
      _count: { applications: 0, versions: 0 },
    });
    expect(isDraftDeletable(draft)).toBe(true);

    const draftWithApps = fromJobApiDto({
      id: "job-2",
      title: "Con postulaciones",
      status: "DRAFT",
      currentVersionId: null,
      _count: { applications: 1, versions: 0 },
    });
    expect(isDraftDeletable(draftWithApps)).toBe(false);

    const openJob = fromJobApiDto({
      id: "job-3",
      title: "Publicada",
      status: "OPEN",
      currentVersionId: "ver-1",
      _count: { applications: 0, versions: 1 },
    });
    expect(isDraftDeletable(openJob)).toBe(false);
  });
});
