export type SuiteAppId =
  | "account"
  | "git"
  | "deploy"
  | "errors"
  | "analytics"
  | "translate"
  | "secrets"
  | "design"
  | "notes"
  | "issues"
  | "posts"
  | "calendar"
  | "docs"
  | "sheets"
  | "photos"
  | "map";

export type SuiteApp = {
  id: SuiteAppId;
  name: string;
  job: string;
  subdomain: string;
  // Local dev server port. Production serves every app on 443.
  devPort: number;
};

// The apps that run on soroi.dev. Local dev shows every app.
export const liveApps: ReadonlySet<SuiteAppId> = new Set([
  "notes",
  "issues",
  "translate",
  "secrets",
  "analytics",
  "errors",
  "design",
  "git",
  "posts",
  "calendar",
  "docs",
  "photos",
]);

export const suiteApps: SuiteApp[] = [
  { id: "git", name: "Git", job: "Repositories and merge requests", subdomain: "git", devPort: 3005 },
  { id: "deploy", name: "Deploy", job: "Servers and deploys", subdomain: "deploy", devPort: 3010 },
  { id: "errors", name: "Errors", job: "Error tracking", subdomain: "errors", devPort: 3060 },
  { id: "analytics", name: "Analytics", job: "Website traffic", subdomain: "analytics", devPort: 3014 },
  { id: "translate", name: "Translate", job: "App texts in every language", subdomain: "translate", devPort: 3055 },
  { id: "secrets", name: "Secrets", job: "Team secrets", subdomain: "secrets", devPort: 3086 },
  { id: "design", name: "Design", job: "Screen design", subdomain: "design", devPort: 3095 },
  { id: "notes", name: "Notes", job: "Notes and linked pages", subdomain: "notes", devPort: 3070 },
  { id: "issues", name: "Issues", job: "Issues and boards", subdomain: "issues", devPort: 3017 },
  { id: "posts", name: "Posts", job: "Social posts and ads", subdomain: "posts", devPort: 3120 },
  { id: "calendar", name: "Calendar", job: "Calendars and shared events", subdomain: "calendar", devPort: 3130 },
  { id: "docs", name: "Docs", job: "Documents on real pages", subdomain: "docs", devPort: 3145 },
  { id: "sheets", name: "Sheets", job: "Spreadsheets", subdomain: "sheets", devPort: 3150 },
  { id: "photos", name: "Photos", job: "Photos and videos", subdomain: "photos", devPort: 3140 },
  { id: "map", name: "Map", job: "Maps, routes and live traffic", subdomain: "map", devPort: 3175 },
  { id: "account", name: "Account", job: "Profile, workspaces and sessions", subdomain: "account", devPort: 3075 },
];

export function suiteApp(id: SuiteAppId): SuiteApp {
  return suiteApps.find((app) => app.id === id)!;
}
