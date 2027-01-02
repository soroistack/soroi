import type { SuiteAppId } from "./apps";
import { desktopId, suiteApp } from "./apps";

export const SITE_DEV_PORT = 3080;

// The other half of Soroi: apps for the desktop.
export const DESKTOP_URL = "https://desktop.soroi.dev";

// Soroi's own public status page in Soroi Monitor.
export const STATUS_URL = "https://status.soroi.dev/soroi";

// The one MCP server of every Soroi app.
export const MCP_URL = "https://account.soroi.dev/mcp";

/** The page of an app's desktop version on the Soroi Desktop site. */
export function desktopPackageUrl(desktopPackage: string): string {
  return `${DESKTOP_URL}/${desktopId(desktopPackage)}`;
}

export function isLocal(domain: string) {
  return domain === "localhost" || domain.endsWith(".localhost");
}

// Local dev runs each app on its own port under <app>.soroi.localhost. Production uses https://<app>.soroi.dev.
export function appUrl(id: SuiteAppId, domain: string, path = "/"): string {
  const app = suiteApp(id);
  const origin = isLocal(domain)
    ? `http://${app.subdomain}.${domain}:${app.devPort}`
    : `https://${app.subdomain}.${domain}`;
  return `${origin}${path}`;
}

export function siteUrl(domain: string, path = "/"): string {
  return `${isLocal(domain) ? `http://${domain}:${SITE_DEV_PORT}` : `https://${domain}`}${path}`;
}

/** The origins of every app, for trusted origins and cross-app redirects. */
export function suiteOrigins(domain: string): string[] {
  return [
    new URL(siteUrl(domain)).origin,
    ...(["account", "git", "deploy", "monitor", "analytics", "translate", "secrets", "design", "notes", "issues", "posts", "calendar", "docs", "files", "pdf", "sheets", "photos", "split", "map", "time", "chat", "ads", "support", "mail", "send", "newsletters", "apis", "meet"] as const).map(
      (id) => new URL(appUrl(id, domain)).origin,
    ),
  ];
}
