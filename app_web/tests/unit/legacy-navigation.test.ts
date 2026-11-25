import { describe, expect, it } from "vitest";
import { legacyFlutterTarget, parseComparisonIds } from "@/lib/legacy-navigation";

describe("Identificadores en enlaces de comparación", () => {
  it("conserva el orden y admite el límite del cliente", () => {
    expect(parseComparisonIds("segundo,primero", 2)).toEqual(["segundo", "primero"]);
    expect(parseComparisonIds("c,b,a", 3)).toEqual(["c", "b", "a"]);
    expect(parseComparisonIds("primero", 3, 1)).toEqual(["primero"]);
  });

  it.each([null, "uno", "uno,uno", "uno,dos,tres", "uno,//otro", "uno,%2f", ["uno,dos", "tres,cuatro"], `uno,${"a".repeat(101)}`])(
    "rechaza una selección ambigua o inválida",
    (ids) => expect(parseComparisonIds(ids, 2)).toEqual([]),
  );
});

describe("Marcadores históricos de Flutter Web", () => {
  it("mantiene sólo filtros permitidos y conserva el orden de la comparación", () => {
    expect(legacyFlutterTarget("/student-dashboard?tab=vacancies&type=VACANCY&return=//example.test"))
      .toBe("/student-dashboard?tab=vacancies&type=VACANCY");
    expect(legacyFlutterTarget("/student-job-compare?ids=b,a")).toBe("/student-job-compare?ids=b%2Ca");
    expect(legacyFlutterTarget("/company-vacancies/job/compare?ids=a,b&ids=c,d")).toBe("/company-vacancies/job/compare");
    expect(legacyFlutterTarget("/student-profile-experience-projects/project-1/edit")).toBe("/student-profile-experience-projects/project-1/edit");
  });

  it.each(["//example.test/login", "/company-vacancies/%2f/preview", "/company-vacancies/../edit", "/student-job-detail/a#b", "/api/auth/me"])(
    "descarta destinos ajenos a las rutas recuperables",
    (target) => expect(legacyFlutterTarget(target)).toBeNull(),
  );
});
