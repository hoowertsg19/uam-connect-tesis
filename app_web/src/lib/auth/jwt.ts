import type { Role } from "@/types/api";

export interface DecodedJwtClaims {
  userId?: string;
  id?: string;
  role?: Role;
  authVersion?: number;
  exp?: number;
  iat?: number;
}

const VALID_ROLES = new Set<string>(["ADMIN", "STUDENT", "ALUMNI", "COMPANY"]);

function decodeBase64Url(segment: string): string | null {
  if (!segment || typeof segment !== "string") return null;

  try {
    const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
    const padLength = (4 - (normalized.length % 4)) % 4;
    const padded = normalized + "=".repeat(padLength);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

/**
 * Decodifica únicamente los claims informativos del payload JWT en cliente.
 * Nunca valida firma criptográfica ni sustituye la autoridad de `backend_api`.
 */
export function decodeJwtClaims(token: string): DecodedJwtClaims | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  const payloadSegment = parts[1];
  if (parts.length !== 3 || !payloadSegment) return null;

  const decodedJson = decodeBase64Url(payloadSegment);
  if (!decodedJson) return null;

  try {
    const parsed: unknown = JSON.parse(decodedJson);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return null;
    }

    const record = parsed as Record<string, unknown>;
    const rawRole = typeof record.role === "string" ? record.role : undefined;

    return {
      userId: typeof record.userId === "string" ? record.userId : undefined,
      id: typeof record.id === "string" ? record.id : undefined,
      role: rawRole && VALID_ROLES.has(rawRole) ? (rawRole as Role) : undefined,
      authVersion:
        typeof record.authVersion === "number" && Number.isFinite(record.authVersion)
          ? record.authVersion
          : undefined,
      exp:
        typeof record.exp === "number" && Number.isFinite(record.exp)
          ? record.exp
          : undefined,
      iat:
        typeof record.iat === "number" && Number.isFinite(record.iat)
          ? record.iat
          : undefined,
    };
  } catch {
    return null;
  }
}

/**
 * Indica si el token está malformado o su `exp` venció respecto al reloj local.
 */
export function isJwtExpiredOrMalformed(
  token: string,
  nowMs: number = Date.now(),
  skewSeconds = 5,
): boolean {
  const claims = decodeJwtClaims(token);
  if (!claims) return true;
  if (typeof claims.exp !== "number") return false;
  return claims.exp * 1000 <= nowMs + skewSeconds * 1000;
}
