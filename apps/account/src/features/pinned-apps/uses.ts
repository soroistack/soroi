import type { SuiteAppId } from "@soroi/suite/urls";
import { appRuns } from "@soroi/suite/urls";

// The answers to "What will you use Soroi for?" and the apps that each one pins.
// `auth.users.signup_uses` stores the ids, so never rename one.
export const uses = [
  {
    id: "software",
    name: "Building software",
    apps: [
      "git",
      "deploy",
      "monitor",
      "issues",
      "analytics",
      "translate",
      "secrets",
    ],
  },
  {
    id: "team",
    name: "Running a team or company",
    apps: ["docs", "sheets", "chat", "calendar", "time", "files", "support"],
  },
  {
    id: "personal",
    name: "Personal and family",
    apps: ["notes", "photos", "secrets", "calendar", "split", "map"],
  },
] as const satisfies { id: string; name: string; apps: SuiteAppId[] }[];

export type UseId = (typeof uses)[number]["id"];

// Leaves out apps that are not live, also in local dev, where the switcher lists them.
export function starterApps(picked: UseId[]): SuiteAppId[] {
  const apps = uses
    .filter((use) => picked.includes(use.id))
    .flatMap((use): SuiteAppId[] => [...use.apps]);
  return [...new Set(apps)].filter((id) => appRuns(id, false));
}
