import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function ensureStorage(name: "localStorage" | "sessionStorage") {
  if (typeof window === "undefined") return;
  let usable = false;
  try {
    const existing = window[name];
    usable =
      existing !== undefined &&
      typeof existing.getItem === "function" &&
      typeof existing.clear === "function";
  } catch {
    usable = false;
  }

  if (!usable) {
    Object.defineProperty(window, name, {
      configurable: true,
      writable: true,
      value: createMemoryStorage(),
    });
  }
}

ensureStorage("localStorage");
ensureStorage("sessionStorage");

afterEach(() => {
  cleanup();
});
