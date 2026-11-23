import { api } from "./api";
import { currentPage } from "./router";

export type Theme = "system" | "light" | "dark";

function isTheme(t: unknown): t is Theme {
  return t === "system" || t === "light" || t === "dark";
}

// getTheme returns the saved choice: the account's for a logged-in user, else this browser's.
export function getTheme(): Theme {
  const pref = document.documentElement.dataset.themePref;
  if (isTheme(pref)) return pref;
  try {
    const t = localStorage.getItem("theme");
    if (isTheme(t)) return t;
  } catch {}
  return "system";
}

function apply(t: Theme) {
  if (t === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
}

// setTheme applies the theme at once. It saves it to the account when logged in, else to this browser.
export async function setTheme(t: Theme) {
  apply(t);
  if (currentPage().viewer) {
    document.documentElement.dataset.themePref = t;
    await api("PUT", "/api/account/theme", { theme: t });
    return;
  }
  try {
    if (t === "system") localStorage.removeItem("theme");
    else localStorage.setItem("theme", t);
  } catch {}
}

// cycleTheme goes system, light, dark and back.
export function cycleTheme(): Theme {
  const next: Record<Theme, Theme> = { system: "light", light: "dark", dark: "system" };
  const t = next[getTheme()];
  setTheme(t);
  return t;
}
