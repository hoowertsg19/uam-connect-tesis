import { Blob as NativeBlob, File as NativeFile } from "node:buffer";
import { afterEach, describe, expect, it, vi } from "vitest";

const r2 = "https://" + "a".repeat(32) + ".r2.cloudflarestorage.com/private-test/quarantine/fixture?X-Amz-Signature=synthetic";
const json = (data: unknown, status = 200) => new Response(JSON.stringify({ success: true, data }), {
  status, headers: { "Content-Type": "application/json" },
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

async function client(getToken = () => "session-synthetic") {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_UAM_R2_FILES", "true");
  const { ApiClient } = await import("@/lib/api/client");
  return new ApiClient({ getToken });
}

describe("Traslado de documentos de tesis", () => {
  it("envía bytes a R2 sin credenciales de sesión y confirma el formulario original", async () => {
    const api = await client();
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(json({ url: r2, ticket: "fixture" }, 201))
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      .mockResolvedValueOnce(json({ revision: 1 }));
    vi.stubGlobal("fetch", fetcher);
    const body = new FormData();
    body.set("file", new File(["pdf"], "horario.pdf", { type: "application/pdf" }));
    body.set("revision", "0");

    await expect(api.put("/profile/student/schedule/document", body, { auth: "required" })).resolves.toEqual({ revision: 1 });
    expect(fetcher.mock.calls[0]?.[1]?.headers).toEqual(expect.any(Headers));
    expect(new Headers(fetcher.mock.calls[0]?.[1]?.headers).get("Authorization")).toBe("Bearer session-synthetic");
    expect(String(fetcher.mock.calls[1]?.[0])).toBe(r2);
    expect(fetcher.mock.calls[1]?.[1]).toMatchObject({ method: "PUT", credentials: "omit", redirect: "error" });
    expect(new Headers(fetcher.mock.calls[1]?.[1]?.headers).has("Authorization")).toBe(false);
    expect(JSON.parse(String(fetcher.mock.calls[2]?.[1]?.body))).toEqual({ revision: "0", __uamFile: "fixture" });
  });

  it("descarga un PDF autorizado y comprueba el tamaño con un fetch independiente", async () => {
    const api = await client();
    vi.stubGlobal("File", NativeFile);
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(json({ url: r2, filename: "privado.pdf", mimeType: "application/pdf", byteSize: 3 }))
      .mockResolvedValueOnce(Object.assign(new Response("pdf", { headers: { "Content-Type": "application/pdf" } }), { blob: async () => new NativeBlob(["pdf"], { type: "application/pdf" }) }));
    vi.stubGlobal("fetch", fetcher);
    const result = await api.getPrivateCv("/profile/student/cv/download", new AbortController().signal);
    expect(result.name).toBe("privado.pdf");
    expect(result.size).toBe(3);
    expect(new Headers(fetcher.mock.calls[0]?.[1]?.headers).get("X-UAM-File-Transfer")).toBe("signed");
    expect(fetcher.mock.calls[1]?.[1]).toMatchObject({ credentials: "omit", redirect: "error" });
    expect(fetcher.mock.calls[1]?.[1]?.headers).toBeUndefined();
  });

  it("rechaza una URL ajena y evita reenviar un archivo si cambia la sesión", async () => {
    let session = "original";
    const api = await client(() => session);
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(json({ url: "https://untrusted.example.invalid/file", ticket: "fixture" }, 201))
      .mockImplementationOnce(async () => {
        session = "different";
        return json({ url: r2, ticket: "fixture" }, 201);
      });
    vi.stubGlobal("fetch", fetcher);
    const body = new FormData();
    body.set("cv", new File(["pdf"], "cv.pdf", { type: "application/pdf" }));
    const submit = () => api.post("/profile/student/cv", body, { auth: "required" });

    await expect(submit()).rejects.toMatchObject({ kind: "invalid_response" });
    await expect(submit()).rejects.toMatchObject({ kind: "aborted" });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
