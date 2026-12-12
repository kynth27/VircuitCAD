import { create } from "zustand";

const THEME_STORAGE_KEY = "vircuitcad.theme";

function browserStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

function readTheme(storage = browserStorage()): "light" | "dark" {
  if (storage === null) return "dark";
  try {
    return storage.getItem("vircuitcad.theme") === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

function applyTheme(theme: "light" | "dark", storage = browserStorage()): void {
  if (typeof document !== "undefined") document.documentElement.dataset.theme = theme;
  if (storage === null) return;
  try {
    storage.setItem(THEME_STORAGE_KEY, theme);
  } catch {}
}

interface ThemeState {
  theme: "light" | "dark";
  setTheme: (theme: "light" | "dark") => void;
  toggle: () => void;
}

export const useThemeStore = create<ThemeState>()((set, get) => ({
  theme: readTheme(),
  setTheme(theme) {
    applyTheme(theme);
    set({ theme });
  },
  toggle() {
    get().setTheme(get().theme === "dark" ? "light" : "dark");
  },
}));

export function applyStoredTheme(): void {
  applyTheme(readTheme());
}

// Make store available globally for debugging
if (typeof window !== "undefined") {
  (window as any).__LCD_THEME_STORE__ = useThemeStore;
}