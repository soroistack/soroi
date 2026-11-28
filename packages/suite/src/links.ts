import type { SuiteAppId } from "./apps";
import { suiteApps } from "./apps";
import { appLogos } from "./logos";
import { appUrl } from "./urls";

export type SuiteLink = { id: SuiteAppId; name: string; job: string; href: string; logo: string; current: boolean };

/** Every app as a link, for apps that add an "Apps" group to their own command palette. */
export function suiteLinks(current: SuiteAppId, domain: string): SuiteLink[] {
  return suiteApps.map((app) => ({
    id: app.id,
    name: `Soroi ${app.name}`,
    job: app.job,
    href: appUrl(app.id, domain),
    logo: appLogos[app.id],
    current: app.id === current,
  }));
}
