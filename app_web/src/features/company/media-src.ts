import { buildApiUrl } from "@/lib/api/config";

export function resolveMediaSrc(url: string | null | undefined): string | null {
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith("/api/")) {
    const base = buildApiUrl("/").replace(/\/api\/?$/, "");
    return `${base}${url}`;
  }
  return buildApiUrl(url);
}
