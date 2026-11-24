import { notFound, redirect } from "next/navigation";
import { LegacyFlutterRedirect } from "@/features/auth/components/legacy-flutter-redirect";
import { legacyFlutterTarget } from "@/lib/legacy-navigation";

export default async function FlutterBasePath({
  params,
  searchParams,
}: {
  params: Promise<{ legacyPath?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ legacyPath }, source] = await Promise.all([params, searchParams]);
  if (!legacyPath?.length) return <LegacyFlutterRedirect fallback="/role-selection" />;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(source)) {
    if (typeof value === "string") query.set(key, value);
  }
  const target = legacyFlutterTarget(`/${legacyPath.map(encodeURIComponent).join("/")}${query.size ? `?${query}` : ""}`);
  if (!target) notFound();
  redirect(target);
}
