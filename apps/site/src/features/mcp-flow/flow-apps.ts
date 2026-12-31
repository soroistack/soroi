import { apps } from "~/features/catalog/apps";

export function flowApp(id: string) {
  const app = apps.find((entry) => entry.id === id);
  if (!app) throw new Error(`No app ${id}`);
  const shortName = app.name;
  if ("logo" in app) {
    return { shortName, accent: app.accent, logo: app.logo, Icon: undefined };
  }
  return {
    shortName,
    accent: "var(--fg-subtle)",
    logo: undefined,
    Icon: app.icon,
  };
}
