/**
 * D02 — Almacén de sesión web aislado por pestaña.
 *
 * Replica exactamente la garantía de `app_movil/lib/core/services/browser_session_store.dart`:
 * 1. Usa `window.sessionStorage` (aislado por pestaña) + marca de control SIN credenciales
 *    en `window.name` (`uam.session.v2:<binding>`).
 * 2. Nunca almacena JWT en `localStorage` ni en cookies compartidas entre pestañas.
 * 3. Invalida `window.name` ANTES de borrar `sessionStorage`, impidiendo que un registro
 *    residual sea reutilizado si una de las operaciones falla.
 * 4. Si se duplica una pestaña o el registro está corrupto/desemparejado, descarta y limpia.
 */

export const TAB_SESSION_STORAGE_KEY = "uam.session.v2";
export const TAB_SESSION_CONTROL_PREFIX = "uam.session.v2:";

const BINDING_PATTERN = /^[A-Za-z0-9_-]{32}$/;
const LEGACY_KEYS = ["FlutterSecureStorage.company_jwt", "company_jwt"] as const;

export class SessionStorageUnavailableError extends Error {
  constructor(message = "El almacenamiento de sesión de la pestaña no está disponible.") {
    super(message);
    this.name = "SessionStorageUnavailableError";
  }
}

export interface TabStorageAdapter {
  readRecord: () => string | null;
  writeRecord: (value: string) => void;
  removeRecord: () => void;
  readControl: () => string;
  writeControl: (value: string) => void;
  retireLegacy: () => void;
}

interface StoredTabSessionRecord {
  v: number;
  binding: string;
  jwt: string;
}

function generateCryptoBinding(): string {
  const bytes = new Uint8Array(24);
  if (typeof globalThis.crypto !== "undefined" && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    throw new SessionStorageUnavailableError(
      "Web Crypto API no está disponible para enlazar la sesión de la pestaña.",
    );
  }
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function createBrowserStorageAdapter(): TabStorageAdapter {
  return {
    readRecord: () => window.sessionStorage.getItem(TAB_SESSION_STORAGE_KEY),
    writeRecord: (value) => window.sessionStorage.setItem(TAB_SESSION_STORAGE_KEY, value),
    removeRecord: () => window.sessionStorage.removeItem(TAB_SESSION_STORAGE_KEY),
    readControl: () => window.name,
    writeControl: (value) => {
      window.name = value;
    },
    retireLegacy: () => {
      for (const legacyKey of LEGACY_KEYS) {
        window.localStorage.removeItem(legacyKey);
        if (window.localStorage.getItem(legacyKey) !== null) {
          throw new SessionStorageUnavailableError();
        }
      }
    },
  };
}

export class TabSessionStore {
  private readonly adapter?: TabStorageAdapter;
  private readonly createBinding: () => string;

  constructor(adapter?: TabStorageAdapter, createBinding: () => string = generateCryptoBinding) {
    this.adapter = adapter;
    this.createBinding = createBinding;
  }

  private getAdapter(): TabStorageAdapter | null {
    if (this.adapter) return this.adapter;
    if (typeof window === "undefined") return null;
    return createBrowserStorageAdapter();
  }

  private invalidateControl(adapter: TabStorageAdapter): void {
    adapter.writeControl("");
    if (adapter.readControl().length > 0) {
      throw new SessionStorageUnavailableError();
    }
  }

  private removeRecord(adapter: TabStorageAdapter): void {
    adapter.removeRecord();
    if (adapter.readRecord() !== null) {
      throw new SessionStorageUnavailableError();
    }
  }

  /**
   * Lee el JWT válido de la pestaña actual o `null` si no existe sesión en esta pestaña.
   */
  public read(): string | null {
    const adapter = this.getAdapter();
    if (!adapter) return null;

    try {
      adapter.retireLegacy();
      const raw = adapter.readRecord();
      if (raw === null) return null;

      let parsed: Partial<StoredTabSessionRecord> | null = null;
      try {
        const decoded: unknown = JSON.parse(raw);
        if (typeof decoded === "object" && decoded !== null) {
          parsed = decoded as Partial<StoredTabSessionRecord>;
        }
      } catch {
        parsed = null;
      }

      const binding = parsed?.binding;
      const jwt = parsed?.jwt;
      const expectedControl =
        typeof binding === "string" ? `${TAB_SESSION_CONTROL_PREFIX}${binding}` : "";

      if (
        parsed?.v !== 2 ||
        typeof binding !== "string" ||
        !BINDING_PATTERN.test(binding) ||
        adapter.readControl() !== expectedControl ||
        typeof jwt !== "string" ||
        jwt.length === 0
      ) {
        this.invalidateControl(adapter);
        this.removeRecord(adapter);
        return null;
      }

      return jwt;
    } catch {
      throw new SessionStorageUnavailableError();
    }
  }

  /**
   * Persiste un JWT aislado en la pestaña actual. Un string vacío limpia la sesión.
   */
  public write(token: string): void {
    const adapter = this.getAdapter();
    if (!adapter) {
      throw new SessionStorageUnavailableError(
        "No se puede persistir sesión fuera del entorno del navegador.",
      );
    }

    try {
      this.invalidateControl(adapter);
      adapter.retireLegacy();

      if (!token) {
        this.removeRecord(adapter);
        return;
      }

      const binding = this.createBinding();
      const encoded = JSON.stringify({ v: 2, binding, jwt: token });
      adapter.writeRecord(encoded);
      if (adapter.readRecord() !== encoded) {
        throw new SessionStorageUnavailableError();
      }

      const control = `${TAB_SESSION_CONTROL_PREFIX}${binding}`;
      adapter.writeControl(control);
      if (adapter.readControl() !== control) {
        throw new SessionStorageUnavailableError();
      }
    } catch (error) {
      if (error instanceof SessionStorageUnavailableError) throw error;
      throw new SessionStorageUnavailableError();
    }
  }

  /**
   * Limpia la sesión únicamente de la pestaña actual sin afectar otras pestañas abiertas.
   */
  public clear(): void {
    const adapter = this.getAdapter();
    if (!adapter) return;

    let failed = false;
    try {
      this.invalidateControl(adapter);
    } catch {
      failed = true;
    }
    try {
      this.removeRecord(adapter);
    } catch {
      failed = true;
    }
    try {
      adapter.retireLegacy();
    } catch {
      failed = true;
    }

    if (failed) {
      throw new SessionStorageUnavailableError();
    }
  }
}

export const tabSessionStore = new TabSessionStore();
