import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  SessionStorageUnavailableError,
  TAB_SESSION_CONTROL_PREFIX,
  TAB_SESSION_STORAGE_KEY,
  TabSessionStore,
  type TabStorageAdapter,
} from "@/lib/auth/tab-session-store";

describe("TabSessionStore (aislamiento D02 por pestaña)", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    window.localStorage.clear();
    window.name = "";
  });

  afterEach(() => {
    window.sessionStorage.clear();
    window.localStorage.clear();
    window.name = "";
  });

  it("persiste y lee el token solo en sessionStorage + window.name sin tocar localStorage ni cookies", () => {
    const store = new TabSessionStore();
    store.write("jwt.token.tab1");

    expect(store.read()).toBe("jwt.token.tab1");
    expect(window.localStorage.length).toBe(0);
    expect(document.cookie).toBe("");
    expect(window.name.startsWith(TAB_SESSION_CONTROL_PREFIX)).toBe(true);
    expect(window.sessionStorage.getItem(TAB_SESSION_STORAGE_KEY)).toContain("jwt.token.tab1");
    expect(window.name).not.toContain("jwt.token.tab1");
  });

  it("aísla dos pestañas simuladas mediante adaptadores independientes", () => {
    const createMemoryTab = () => {
      let record: string | null = null;
      let control = "";
      return {
        readRecord: () => record,
        writeRecord: (v: string) => {
          record = v;
        },
        removeRecord: () => {
          record = null;
        },
        readControl: () => control,
        writeControl: (v: string) => {
          control = v;
        },
        retireLegacy: () => {},
      } satisfies TabStorageAdapter;
    };

    const tabA = new TabSessionStore(createMemoryTab());
    const tabB = new TabSessionStore(createMemoryTab());

    tabA.write("token-participante-A");
    tabB.write("token-empresa-B");

    expect(tabA.read()).toBe("token-participante-A");
    expect(tabB.read()).toBe("token-empresa-B");

    tabA.clear();
    expect(tabA.read()).toBeNull();
    expect(tabB.read()).toBe("token-empresa-B");
  });

  it("descarta sesión si window.name no coincide (pestaña duplicada o alterada)", () => {
    const store = new TabSessionStore();
    store.write("token.original");
    window.name = "uam.session.v2:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

    expect(store.read()).toBeNull();
    expect(window.sessionStorage.getItem(TAB_SESSION_STORAGE_KEY)).toBeNull();
    expect(window.name).toBe("");
  });

  it("descarta registros JSON corruptos en sessionStorage", () => {
    const store = new TabSessionStore();
    window.sessionStorage.setItem(TAB_SESSION_STORAGE_KEY, "{json-invalido");

    expect(store.read()).toBeNull();
    expect(window.sessionStorage.getItem(TAB_SESSION_STORAGE_KEY)).toBeNull();
  });

  it("retira claves heredadas sin tocar claves ajenas como uam_admin_token", () => {
    const store = new TabSessionStore();
    window.localStorage.setItem("company_jwt", "legacy-jwt");
    window.localStorage.setItem("FlutterSecureStorage.company_jwt", "legacy-flutter-jwt");
    window.localStorage.setItem("uam_admin_token", "admin-jwt-separado");

    store.write("nuevo-jwt-limpio");

    expect(window.localStorage.getItem("company_jwt")).toBeNull();
    expect(window.localStorage.getItem("FlutterSecureStorage.company_jwt")).toBeNull();
    expect(window.localStorage.getItem("uam_admin_token")).toBe("admin-jwt-separado");
  });

  it("invalida window.name ANTES de eliminar sessionStorage durante clear()", () => {
    const sequence: string[] = [];
    let control = `${TAB_SESSION_CONTROL_PREFIX}AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA`;
    let record: string | null = JSON.stringify({
      v: 2,
      binding: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      jwt: "jwt-123",
    });

    const adapter: TabStorageAdapter = {
      readRecord: () => record,
      writeRecord: (v) => {
        record = v;
      },
      removeRecord: () => {
        sequence.push("removeRecord");
        record = null;
      },
      readControl: () => control,
      writeControl: (v) => {
        sequence.push(`writeControl:${v}`);
        control = v;
      },
      retireLegacy: () => {
        sequence.push("retireLegacy");
      },
    };

    const store = new TabSessionStore(adapter);
    store.clear();

    expect(sequence).toEqual(["writeControl:", "removeRecord", "retireLegacy"]);
  });

  it("lanza SessionStorageUnavailableError si el almacenamiento falla", () => {
    const failingAdapter: TabStorageAdapter = {
      readRecord: () => null,
      writeRecord: () => {
        throw new Error("QuotaExceededError");
      },
      removeRecord: () => {},
      readControl: () => "",
      writeControl: () => {},
      retireLegacy: () => {},
    };

    const store = new TabSessionStore(failingAdapter);
    expect(() => store.write("jwt")).toThrow(SessionStorageUnavailableError);
  });
});
