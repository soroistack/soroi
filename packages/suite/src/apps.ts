export type SuiteAppId =
  | "account"
  | "git"
  | "deploy"
  | "monitor"
  | "analytics"
  | "translate"
  | "secrets"
  | "design"
  | "notes"
  | "issues"
  | "posts"
  | "calendar"
  | "docs"
  | "files"
  | "pdf"
  | "sheets"
  | "photos"
  | "split"
  | "map"
  | "time"
  | "chat"
  | "ads"
  | "support"
  | "mail"
  | "send"
  | "newsletters"
  | "apis"
  | "meet";

export type SuiteApp = {
  id: SuiteAppId;
  name: string;
  job: string;
  subdomain: string;
  // Local dev server port. Production serves every app on 443.
  devPort: number;
  // How the app uses Account's database with role soroi_<id>. "tenant": its own schema there.
  // "reader": it only reads who is signed in. Account's release grants the rights.
  accountDatabase?: "tenant" | "reader";
};

// The apps that run on soroi.dev. Local dev shows every app.
export const liveApps: ReadonlySet<SuiteAppId> = new Set([
  "deploy",
  "notes",
  "issues",
  "translate",
  "secrets",
  "analytics",
  "monitor",
  "design",
  "git",
  "posts",
  "calendar",
  "docs",
  "files",
  "photos",
  "split",
  "sheets",
  "map",
  "time",
  "chat",
  "support",
  "send",
  "newsletters",
  "meet",
  "apis",
]);

export const desktopApps: Partial<Record<SuiteAppId, string>> = {
  notes: "soroi-notes",
  calendar: "dayglass",
  docs: "soroi-docs",
  pdf: "soroi-pdf",
  sheets: "soroi-sheets",
  photos: "soroi-photos",
  time: "soroi-time",
  secrets: "soroi-secrets",
  chat: "soroi-chat",
  posts: "soroi-posts",
};

const archOnlyApps: ReadonlySet<string> = new Set(["soroi-posts"]);

export function isArchOnly(desktopPackage: string) {
  return archOnlyApps.has(desktopPackage);
}

export function desktopSystems(app: SuiteAppId) {
  const desktopPackage = desktopApps[app];
  if (!desktopPackage) return null;
  return isArchOnly(desktopPackage) ? "Arch Linux" : "Linux and macOS";
}

export function desktopId(desktopPackage: string) {
  return desktopPackage.replace(/^soroi-/, "");
}

export const suiteApps: SuiteApp[] = [
  { id: "git", name: "Git", job: "Repositories and merge requests", subdomain: "git", devPort: 3005, accountDatabase: "reader" },
  { id: "deploy", name: "Deploy", job: "Servers and deploys", subdomain: "deploy", devPort: 3010, accountDatabase: "reader" },
  { id: "monitor", name: "Monitor", job: "Errors, uptime and status pages", subdomain: "monitor", devPort: 3060, accountDatabase: "tenant" },
  { id: "analytics", name: "Analytics", job: "Website traffic", subdomain: "analytics", devPort: 3014, accountDatabase: "reader" },
  { id: "translate", name: "Translate", job: "App texts in every language", subdomain: "translate", devPort: 3055, accountDatabase: "tenant" },
  { id: "secrets", name: "Secrets", job: "Passwords", subdomain: "secrets", devPort: 3086, accountDatabase: "tenant" },
  { id: "design", name: "Design", job: "Design boards", subdomain: "design", devPort: 3095, accountDatabase: "tenant" },
  { id: "notes", name: "Notes", job: "Notes and linked pages", subdomain: "notes", devPort: 3070, accountDatabase: "tenant" },
  { id: "issues", name: "Issues", job: "Issues and boards", subdomain: "issues", devPort: 3017, accountDatabase: "tenant" },
  { id: "posts", name: "Posts", job: "Social posts and ads", subdomain: "posts", devPort: 3120, accountDatabase: "tenant" },
  { id: "calendar", name: "Calendar", job: "Calendars and shared events", subdomain: "calendar", devPort: 3130, accountDatabase: "tenant" },
  { id: "docs", name: "Docs", job: "Documents on real pages", subdomain: "docs", devPort: 3145, accountDatabase: "tenant" },
  { id: "files", name: "Files", job: "Files and folders", subdomain: "files", devPort: 3225, accountDatabase: "tenant" },
  { id: "pdf", name: "PDF", job: "Read, mark up and fill in PDFs", subdomain: "pdf", devPort: 3245, accountDatabase: "tenant" },
  { id: "sheets", name: "Sheets", job: "Spreadsheets", subdomain: "sheets", devPort: 3150, accountDatabase: "tenant" },
  { id: "photos", name: "Photos", job: "Photos and videos", subdomain: "photos", devPort: 3140, accountDatabase: "tenant" },
  { id: "split", name: "Split", job: "Shared expenses", subdomain: "split", devPort: 3160, accountDatabase: "tenant" },
  { id: "map", name: "Map", job: "Maps, routes and live traffic", subdomain: "map", devPort: 3175, accountDatabase: "tenant" },
  { id: "time", name: "Time", job: "Time tracking", subdomain: "time", devPort: 3165, accountDatabase: "tenant" },
  { id: "chat", name: "Chat", job: "Team chat", subdomain: "chat", devPort: 3205, accountDatabase: "tenant" },
  // Ad blockers stop every script and style from a host that starts with "ads.".
  { id: "ads", name: "Ads", job: "Google and Meta ads and budgets", subdomain: "campaigns", devPort: 3215, accountDatabase: "tenant" },
  { id: "support", name: "Support", job: "Customer questions", subdomain: "support", devPort: 3220, accountDatabase: "tenant" },
  { id: "mail", name: "Mail", job: "Your Gmail, in Soroi", subdomain: "mail", devPort: 3285, accountDatabase: "tenant" },
  { id: "send", name: "Send", job: "E-mail from your apps", subdomain: "send", devPort: 3255, accountDatabase: "tenant" },
  { id: "newsletters", name: "Newsletters", job: "Mail to your customers", subdomain: "newsletters", devPort: 3295, accountDatabase: "tenant" },
  { id: "apis", name: "APIs", job: "API docs for your team and the public", subdomain: "apis", devPort: 3265, accountDatabase: "tenant" },
  { id: "meet", name: "Meet", job: "Video meetings", subdomain: "meet", devPort: 3235, accountDatabase: "tenant" },
  { id: "account", name: "Account", job: "Profile, workspaces and sessions", subdomain: "account", devPort: 3075 },
];

export function accountDatabaseRole(id: SuiteAppId) {
  return `soroi_${id}`;
}

export function suiteApp(id: SuiteAppId): SuiteApp {
  return suiteApps.find((app) => app.id === id)!;
}
