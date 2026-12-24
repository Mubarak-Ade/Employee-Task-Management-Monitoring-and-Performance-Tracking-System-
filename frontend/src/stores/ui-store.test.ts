import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LANDING_PAGE_OPTIONS,
  applyThemeToDocument,
  resolveTheme,
  useUIStore,
} from "@/stores/ui-store";

function mockMatchMedia(matches: boolean) {
  const listeners: Array<(event: MediaQueryListEvent) => void> = [];
  const media = {
    matches,
    media: "(prefers-color-scheme: dark)",
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn((_: string, listener: (event: MediaQueryListEvent) => void) => {
      listeners.push(listener);
    }),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  };
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => media),
  );
  return { media, listeners };
}

beforeEach(() => {
  window.localStorage.clear();
  useUIStore.getState().resetPreferences();
  document.documentElement.classList.remove("dark");
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("UI preferences store", () => {
  it("updates and persists preferences in empts-ui", () => {
    const state = useUIStore.getState();
    state.setTheme("dark");
    state.setCompactTables(true);
    state.setRelativeTimestamps(false);
    state.setDefaultLandingPath("/tasks");
    state.toggleSidebarCollapsed();

    expect(useUIStore.getState()).toMatchObject({
      theme: "dark",
      compactTables: true,
      relativeTimestamps: false,
      defaultLandingPath: "/tasks",
      sidebarCollapsed: true,
    });

    const persisted = JSON.parse(window.localStorage.getItem("empts-ui") ?? "{}") as {
      state: Record<string, unknown>;
    };
    expect(persisted.state).toMatchObject({
      theme: "dark",
      compactTables: true,
      relativeTimestamps: false,
      defaultLandingPath: "/tasks",
      sidebarCollapsed: true,
    });
    expect(persisted.state).not.toHaveProperty("setTheme");
  });

  it("exposes safe landing page options and resets to defaults", () => {
    const paths = LANDING_PAGE_OPTIONS.map((option) => option.value);
    expect(paths).toContain("/");
    expect(paths).toContain("/tasks");
    expect(paths).toContain("/notifications");
    expect(paths.every((path) => path.startsWith("/"))).toBe(true);

    useUIStore.getState().setTheme("light");
    useUIStore.getState().setCompactTables(true);
    useUIStore.getState().setDefaultLandingPath("/reports");
    useUIStore.getState().resetPreferences();
    expect(useUIStore.getState()).toMatchObject({
      theme: "system",
      compactTables: false,
      relativeTimestamps: true,
      defaultLandingPath: "/",
      sidebarCollapsed: false,
    });
  });
});

describe("theme application", () => {
  it("resolves explicit and system themes", () => {
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
  });

  it("applies dark class according to preference and system setting", () => {
    mockMatchMedia(true);
    applyThemeToDocument("system");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe("dark");

    mockMatchMedia(false);
    applyThemeToDocument("system");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(document.documentElement.style.colorScheme).toBe("light");

    applyThemeToDocument("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    applyThemeToDocument("light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });
});
