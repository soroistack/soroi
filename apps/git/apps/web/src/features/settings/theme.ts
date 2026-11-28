import type { Theme } from "~/features/accounts/accounts";

// Applies a theme at once, before the save comes back. "system" leaves it to the device setting.
export function applyTheme(t: Theme) {
  if (t === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
}

// A visitor's choice lives in this browser. The root route's script reads it before paint.
export function storedTheme(): Theme {
  try {
    const t = localStorage.getItem("theme");
    if (t === "light" || t === "dark") return t;
  } catch {
    // Storage is off, for example in a private window.
  }
  return "system";
}

export function storeTheme(t: Theme) {
  try {
    if (t === "system") localStorage.removeItem("theme");
    else localStorage.setItem("theme", t);
  } catch {
    // Storage is off. The theme still applies until the next page load.
  }
}

export const nextTheme: Record<Theme, Theme> = {
  system: "light",
  light: "dark",
  dark: "system",
};
