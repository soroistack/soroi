import { apps } from "~/features/catalog/apps";

// Planned apps have no logo or accent yet. These keep them apart from the built apps' hues.
const plannedAccents: Record<string, string> = {
  mail: "oklch(0.74 0.15 128)",
  time: "oklch(0.7 0.11 205)",
};

export function flowApp(id: string) {
  const app = apps.find((entry) => entry.id === id);
  if (!app) throw new Error(`No app ${id}`);
  const shortName = app.name.replace(/^Soroi /, "");
  if ("logo" in app) {
    return { shortName, accent: app.accent, logo: app.logo, Icon: undefined };
  }
  return {
    shortName,
    accent: plannedAccents[id] ?? "var(--fg-subtle)",
    logo: undefined,
    Icon: app.icon,
  };
}
