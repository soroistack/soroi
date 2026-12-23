import type { SuiteAppId } from "./apps";
import { suiteApps } from "./apps";
import { appRuns } from "./runtime";
import { appLogos } from "./logos";
import { appUrl, isLocal } from "./urls";

export type SuiteLink = { id: SuiteAppId; name: string; job: string; href: string; logo: string; current: boolean };

/** Every app as a link, for the apps menu and the app groups in command palettes. */
// Account is settings, not an app: the avatar menu links to it, so app lists leave it out.
export function suiteLinks(current: SuiteAppId, domain: string): SuiteLink[] {
  return suiteApps
    .filter((app) => app.id !== "account")
    .filter((app) => app.id === current || appRuns(app.id, isLocal(domain)))
    .map((app) => ({
    id: app.id,
    name: `Soroi ${app.name}`,
    job: app.job,
    href: appUrl(app.id, domain),
    logo: appLogos[app.id],
    current: app.id === current,
  }));
}
