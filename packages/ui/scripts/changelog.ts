// Writes apps/<app>/changelog.json for the landing pages, from the conventional commits.
// Web apps have no versions, so the changes are grouped by day: the feat, fix and perf commits
// that touch apps/<app>/src. Build and self-host changes stay out.
// The images workflow runs it before the build. The files are not committed.
// Run: node packages/ui/scripts/changelog.ts
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

type Change = { kind: "new" | "fix"; text: string };
type Day = { date: string; changes: Change[] };

const root = join(import.meta.dirname, "..", "..", "..");
const MAX_DAYS = 40;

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
};

function properCase(text: string) {
  const result = text
    // "soroi notes" names an app. Host names, paths and package names keep their case.
    .replace(new RegExp(`\\bsoroi (${apps.join("|")})\\b`, "g"), (_, app: string) => `soroi ${capitalize(app)}`)
    .replace(/[\w.@/:-]+/g, (token) => {
      if (/\w\.\w|[@/:]/.test(token)) return token;
      const word = token.replace(/\.$/, "");
      return (WORDS[word] ?? word) + token.slice(word.length);
    });
  return capitalize(result);
}

const capitalize = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

const SUBJECT = /^(feat|fix|perf)(\([^)]*\))?!?:\s*(.+)$/;

function days(app: string): Day[] {
  const log = git("log", "--no-merges", "--format=%cs%x09%s", "--", `apps/${app}/src`);
  const byDate = new Map<string, Change[]>();
  for (const line of log.split("\n").filter(Boolean)) {
    const [date = "", subject = ""] = line.split("\t");
    const match = SUBJECT.exec(subject);
    if (!match) continue;
    const [, type = "", , body = ""] = match;
    // "add soroi files app" also touches the other apps, but it is not a change to them.
    const named = [...body.matchAll(/\bsoroi (\w+)/g)].map((m) => m[1]).filter((n) => n && apps.includes(n));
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

for (const app of apps) {
  writeFileSync(join(root, "apps", app, "changelog.json"), `${JSON.stringify(days(app), null, 2)}\n`);
}
