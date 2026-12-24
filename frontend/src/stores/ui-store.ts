import { create } from "zustand";
import { persist } from "zustand/middleware";

export type ThemePreference = "light" | "dark" | "system";

export const LANDING_PAGE_OPTIONS = [
  { value: "/", label: "Dashboard" },
  { value: "/tasks", label: "Tasks" },
  { value: "/reports", label: "Activity Reports" },
  { value: "/notifications", label: "Notification Centre" },
] as const;

interface UIPreferencesState {
  theme: ThemePreference;
  compactTables: boolean;
  relativeTimestamps: boolean;
  defaultLandingPath: string;
  sidebarCollapsed: boolean;
  setTheme: (theme: ThemePreference) => void;
  setCompactTables: (value: boolean) => void;
  setRelativeTimestamps: (value: boolean) => void;
  setDefaultLandingPath: (path: string) => void;
  setSidebarCollapsed: (value: boolean) => void;
  toggleSidebarCollapsed: () => void;
  resetPreferences: () => void;
}

const DEFAULT_PREFERENCES = {
  theme: "system" as ThemePreference,
  compactTables: false,
  relativeTimestamps: true,
  defaultLandingPath: "/",
  sidebarCollapsed: false,
};

export const useUIStore = create<UIPreferencesState>()(
  persist(
    (set) => ({
      ...DEFAULT_PREFERENCES,
      setTheme: (theme) => set({ theme }),
      setCompactTables: (compactTables) => set({ compactTables }),
      setRelativeTimestamps: (relativeTimestamps) => set({ relativeTimestamps }),
      setDefaultLandingPath: (defaultLandingPath) => set({ defaultLandingPath }),
      setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
      toggleSidebarCollapsed: () =>
        set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
      resetPreferences: () => set({ ...DEFAULT_PREFERENCES }),
    }),
    {
      name: "empts-ui",
      partialize: (state) => ({
        theme: state.theme,
        compactTables: state.compactTables,
        relativeTimestamps: state.relativeTimestamps,
        defaultLandingPath: state.defaultLandingPath,
        sidebarCollapsed: state.sidebarCollapsed,
      }),
    },
  ),
);

export function resolveTheme(theme: ThemePreference, prefersDark = false): "light" | "dark" {
  if (theme === "system") return prefersDark ? "dark" : "light";
  return theme;
}

export function applyThemeToDocument(theme: ThemePreference): void {
  const prefersDark =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches;
  const resolved = resolveTheme(theme, prefersDark);
  if (typeof document !== "undefined") {
    document.documentElement.classList.toggle("dark", resolved === "dark");
    document.documentElement.style.colorScheme = resolved;
  }
}
