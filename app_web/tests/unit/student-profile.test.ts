import { describe, expect, it, vi } from "vitest";
import { Blob as NativeBlob, File as NativeFile } from "node:buffer";
import { ApiClient } from "@/lib/api";
import type { ParticipantProfile } from "@/features/participant/dashboard-api";
import { getProfileCompletion } from "@/features/participant/profile-completion";
import { entryPayload } from "@/features/participant/student-profile-entries";
import { profileLink, validateProfileFile } from "@/features/participant/student-profile-api";
import { cvFileTypes } from "@/lib/cv-file";

describe("Perfil profesional del participante", () => {
  it("aplica los siete pesos de Flutter y omite texto en blanco", () => {
    const base = { profilePictureUrl: "", preferredCity: " ", availability: "", languages: [], cvUrl: "", skills: [" "], experienceProjects: [] } as unknown as ParticipantProfile;
    const criteria = [
      [{ profilePictureUrl: "photo" }, 15], [{ preferredCity: "Managua" }, 15],
      [{ availability: "Flexible" }, 15], [{ languages: [{ language: "SPANISH", level: "NATIVE" }] }, 15],
      [{ hasCv: true }, 15], [{ skills: ["TypeScript"] }, 10], [{ experienceProjects: [{ id: "1" }] }, 15],
    ] as const;
    expect(getProfileCompletion(base).percent).toBe(0);
    for (const [fields, weight] of criteria) {
      expect(getProfileCompletion(Object.assign({}, base, fields)).percent).toBe(weight);
    }
    expect(getProfileCompletion(Object.assign({}, base, ...criteria.map(([fields]) => fields))).percent).toBe(100);
  });

  it("valida el intervalo, los enlaces y el estado actual", () => {
    const form = new FormData();
    Object.entries({ type: "WORK", title: "Prueba", organization: "UAM", description: "Ejemplo",
      startDate: "2025-01-01", endDate: "2024-12-31", projectUrl: "javascript:alert(1)" })
      .forEach(([key, value]) => form.set(key, value));
    expect(entryPayload(form).errors).toHaveProperty("endDate");
    expect(entryPayload(form).errors).toHaveProperty("projectUrl");
    form.set("isCurrent", "on");
    form.set("projectUrl", "https://example.test/");
    expect(entryPayload(form)).toMatchObject({ errors: {}, input: { endDate: null, isCurrent: true } });
    expect(profileLink("https://user:pass@example.test/")).toBeNull();
  });

  it("rechaza archivos que superan el límite sin leer su contenido", async () => {
    const large = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "prueba.pdf", { type: "application/pdf" });
    await expect(validateProfileFile(large, "cv")).resolves.toMatch(/5 MB/);
  });

  it("descarga el PDF autenticado y rechaza una respuesta de otra sesión", async () => {
    let token = "synthetic-session-a";
    const onUnauthorized = vi.fn();
    const fakeFetch = vi.fn<typeof fetch>(async () => Object.assign(new Response("%PDF-1.7", { headers: { "Content-Type": "application/pdf" } }), { blob: async () => new NativeBlob(["%PDF-1.7"], { type: "application/pdf" }) }));
    vi.stubGlobal("fetch", fakeFetch);
    vi.stubGlobal("File", NativeFile);
    try {
      const client = new ApiClient({ getToken: () => token, onUnauthorized });
      const signal = new AbortController().signal;
      const pdf = await client.getPrivateCv("/profile/student/cv/download", signal);
      expect(pdf.type).toBe("application/pdf");
      expect(pdf.size).toBe(8);
      expect(fakeFetch).toHaveBeenLastCalledWith(expect.stringContaining("/profile/student/cv/download"), expect.objectContaining({
        redirect: "error", cache: "no-store", credentials: "omit", headers: expect.any(Headers),
      }));
      fakeFetch.mockImplementationOnce(async () => {
        token = "synthetic-session-b";
        return Object.assign(new Response("%PDF-1.7", { headers: { "Content-Type": "application/pdf" } }), { blob: async () => new NativeBlob(["%PDF-1.7"], { type: "application/pdf" }) });
      });
      await expect(client.getPrivateCv("/profile/student/cv/download", signal)).rejects.toMatchObject({ kind: "aborted" });
      fakeFetch.mockResolvedValueOnce(new Response(JSON.stringify({ code: "SESSION_REVOKED" }), {
        status: 401, headers: { "Content-Type": "application/json" },
      }));
      await expect(client.getPrivateCv("/profile/student/cv/download", signal)).rejects.toMatchObject({ status: 401 });
      expect(onUnauthorized).toHaveBeenCalledWith("SESSION_REVOKED");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("valida los formatos del selector y usa el nombre seguro de descarga", async () => {
    const signal = new AbortController().signal;
    const client = new ApiClient({ getToken: () => "synthetic-session" });
    const fakeFetch = vi.fn();
    vi.stubGlobal("fetch", fakeFetch);
    vi.stubGlobal("File", NativeFile);
    try {
      for (const [mime, { signature, extension }] of Object.entries(cvFileTypes)) {
        const name = `CV de prueba.${extension === "jpg" ? "jpeg" : extension}`;
        const bytes = new Uint8Array(signature);
        await expect(validateProfileFile(new File([bytes], name), "cv")).resolves.toBeNull();
        fakeFetch.mockResolvedValueOnce(new Response(bytes, {
          headers: { "Content-Type": mime, "Content-Disposition": `attachment; filename="${name}"` },
        }));
        await expect(client.getPrivateCv("/profile/student/cv/download", signal)).resolves.toMatchObject({ name, type: mime });
      }
      await expect(validateProfileFile(new File(["%PDF-"], "CV.png"), "cv")).resolves.toMatch(/no coincide/);
      fakeFetch.mockResolvedValueOnce(new Response("placeholder", { headers: { "Content-Type": "text/html" } }));
      await expect(client.getPrivateCv("/profile/student/cv/download", signal)).rejects.toMatchObject({ kind: "invalid_response" });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
