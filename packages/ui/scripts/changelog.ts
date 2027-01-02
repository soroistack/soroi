// Writes apps/<app>/changelog.json for the landing pages, from the conventional commits.
// Web apps have no versions, so the changes are grouped by day: the feat, fix and perf commits
// that touch apps/<app>/src. Build and self-host changes stay out.
// apps/site/changelog.json is all apps together instead, for the soroi.dev front page.
// The images workflow runs it before the build. The files are not committed.
// Run: node packages/ui/scripts/changelog.ts
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

type Change = { kind: "new" | "fix"; text: string };
type Day = { date: string; changes: Change[] };

// Folders of renamed apps. Their old commits count for the new name.
const FORMER: Record<string, string> = { errors: "monitor", campaigns: "newsletters" };

const root = join(import.meta.dirname, "..", "..", "..");
const MAX_DAYS = 40;
const SITE_DAYS = 20;

const git = (...args: string[]) =>
  execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim();

const apps = readdirSync(join(root, "apps"))
  .filter((name) => !name.endsWith("-mobile") && existsSync(join(root, "apps", name, "package.json")))
  .sort();

// Commit subjects are lower case. These words keep their own case on the page.
const WORDS: Record<string, string> = {
  soroi: "Soroi", mcp: "MCP", ui: "UI", api: "API", pdf: "PDF", csv: "CSV", tsv: "TSV", xlsx: "XLSX",
  ods: "ODS", docx: "DOCX", pptx: "PPTX", ical: "iCal", url: "URL", urls: "URLs", json: "JSON", html: "HTML",
  ssh: "SSH", dns: "DNS", ip: "IP", ips: "IPs", s3: "S3", postgres: "Postgres", github: "GitHub",
  gitlab: "GitLab", google: "Google", gmail: "Gmail", claude: "Claude", oauth: "OAuth", sso: "SSO",
  "2fa": "2FA", totp: "TOTP", macos: "macOS", ios: "iOS", android: "Android", linux: "Linux", dokkr: "Dokkr",
  hetzner: "Hetzner", resend: "Resend", noto: "Noto", markdown: "Markdown", ci: "CI", cdn: "CDN",
  e2e: "E2E", id: "ID", ids: "IDs", sdk: "SDK", vat: "VAT", eur: "EUR", ctrl: "Ctrl", alt: "Alt",
  apis: "APIs", laravel: "Laravel", nova: "Nova", node: "Node", python: "Python", django: "Django", flask: "Flask",
};

function properCase(text: string) {
  const result = text
    // "soroi notes" names an app. Host names, paths and package names keep their case.
    .replace(new RegExp(`\\bsoroi (${[...apps, ...Object.keys(FORMER)].join("|")})\\b`, "g"), (_, app: string) => `soroi ${WORDS[app] ?? capitalize(FORMER[app] ?? app)}`)
    .replace(/[\w.@/:-]+/g, (token) => {
      if (/\w\.\w|[@/:]/.test(token)) return token;
      const word = token.replace(/\.$/, "");
      return (WORDS[word] ?? word) + token.slice(word.length);
    });
  return capitalize(result);
}

const capitalize = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

const SUBJECT = /^(feat|fix|perf)(\([^)]*\))?!?:\s*(.+)$/;

const TAKEN_BACK = /\bgifs\b/;

const webFolder = (app: string) => (app === "git" ? "apps/git/apps/web" : `apps/${app}`);

function days(app: string): Day[] {
  const log = git("log", "--no-merges", "--format=%cs%x09%s", "--", `${webFolder(app)}/src`,
    ...Object.keys(FORMER).filter((old) => FORMER[old] === app).map((old) => `apps/${old}/src`));
  const byDate = new Map<string, Change[]>();
  for (const line of log.split("\n").filter(Boolean)) {
    const [date = "", subject = ""] = line.split("\t");
    const match = SUBJECT.exec(subject);
    if (!match) continue;
    const [, type = "", , body = ""] = match;
    if (TAKEN_BACK.test(body)) continue;
    // A new landing page is not a change to the app.
    if (/\blandings?\b/.test(body)) continue;
    // "add soroi files app" also touches the other apps, but it is not a change to them.
    const named = [...body.matchAll(/\bsoroi (\w+)/g)].map((m) => FORMER[m[1] ?? ""] ?? m[1]).filter((n) => n && apps.includes(n));
    if (named.length > 0 && !named.includes(app)) continue;
    // Drops task ids like (KAA-50) and the (WIP) mark.
    const text = properCase(body.replace(/\s*\((?:[A-Z]+-\d+|WIP)\)/g, "").trim());
    if (!text) continue;
    const list = byDate.get(date) ?? [];
    if (!list.some((change) => change.text === text)) list.push({ kind: type === "feat" ? "new" : "fix", text });
    byDate.set(date, list);
  }
  return [...byDate].slice(0, MAX_DAYS).map(([date, changes]) => ({ date, changes }));
}

const write = (app: string, data: unknown) =>
  writeFileSync(join(root, webFolder(app), "changelog.json"), `${JSON.stringify(data, null, 2)}\n`);

// One commit can touch several apps: the site shows it once, with every app's name.
const site = new Map<string, (Change & { apps: string[] })[]>();
for (const app of apps.filter((name) => name !== "site")) {
  const list = days(app);
  write(app, list);
  for (const day of list) {
    const changes = site.get(day.date) ?? [];
    for (const change of day.changes) {
      const same = changes.find((other) => other.text === change.text);
      if (same) same.apps.push(app);
      else changes.push({ apps: [app], ...change });
    }
    site.set(day.date, changes);
  }
}
write(
  "site",
  [...site]
    .sort(([a], [b]) => b.localeCompare(a))
    .slice(0, SITE_DAYS)
    .map(([date, changes]) => ({ date, changes })),
);
