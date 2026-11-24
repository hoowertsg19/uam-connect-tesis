import { ApiError } from "./errors";

export const r2FilesEnabled = process.env.NEXT_PUBLIC_UAM_R2_FILES === "true";

const stagedRoutes = [
  [/^\/profile\/student\/cv$/, "cv"],
  [/^\/profile\/student\/schedule\/(?:document|import\/analyze)$/, "file"],
  [/^\/participants\/(?:jobs\/[\w-]+\/apply|applications\/[\w-]+\/cv)$/, "cv"],
] as const;

export function stagedFile(path: string, body: unknown) {
  if (!r2FilesEnabled || !(body instanceof FormData)) return null;
  const field = stagedRoutes.find(([route]) => route.test(path.split("?")[0] ?? ""))?.[1];
  if (!field) return null;
  const file = body.get(field);
  return file instanceof File ? { field, file } : null;
}

export function r2TransferUrl(value: unknown) {
  let url: URL;
  try { url = new URL(typeof value === "string" ? value : ""); }
  catch { throw transferFailure(); }
  if (!/^https:\/\/[a-f0-9]{32}(?:\.(?:eu|fedramp))?\.r2\.cloudflarestorage\.com$/i.test(url.origin) ||
      url.username || url.password || url.hash || !url.searchParams.has("X-Amz-Signature")) throw transferFailure();
  return url;
}

export function transferFailure() {
  return new ApiError({ kind: "invalid_response", message: "No se pudo verificar la transferencia del archivo." });
}
