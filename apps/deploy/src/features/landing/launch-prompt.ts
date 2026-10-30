// Reads a plain-language launch request, e.g. "I have an app called combobulator on GitHub.
// It uses Postgres. Put it online at combobulator.app." The landing demo and the
// signed-in hand-off use it. Simple patterns only: it never calls a model.

export const EXAMPLE_PROMPTS = [
  "I have an app called combobulator on GitHub. It uses Postgres. Put it online at combobulator.app.",
  "Put my recipe-box app online at recipebox.dev. It's on GitLab and needs a MySQL database.",
  "Launch github.com/ana/plant-water with a Postgres database at plantwater.io.",
  "My app habit-log is on GitHub. No database. Put it on habitlog.net.",
] as const;

export const DEFAULT_APP_NAME = "my-app";
const MAX_APP_NAME_LENGTH = 30;

export type DemoDatabase = "postgres" | "mysql" | null;
export type GitProvider = "github" | "gitlab" | null;

export interface LaunchRequest {
  appName: string;
  database: DemoDatabase;
  domain: string | null;
  gitProvider: GitProvider;
  // "owner/name" when the text has a repository URL.
  repo: string | null;
}

// Lowercase letters, digits and hyphens, the same shape server and project names use.
export function toAppSlug(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_APP_NAME_LENGTH)
    .replace(/-+$/, "");
}

const REPO_URL = /\b(github|gitlab)\.com\/([\w.-]+)\/([\w.-]+)/i;
const NAME = String.raw`["'“]?([a-z0-9][\w.-]*[a-z0-9]|[a-z0-9])["'”]?`;
// Strongest signal first: "called X", then "app X", then "my X app".
const NAME_PATTERNS = [
  new RegExp(String.raw`\b(?:called|named|name is)\s+${NAME}`, "gi"),
  new RegExp(String.raw`(?:^|\s)app\s+${NAME}`, "gi"),
  new RegExp(String.raw`\bmy\s+${NAME}\s+(?:app|site|project)\b`, "gi"),
];
const DOMAIN = /\b((?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,24})\b/gi;
// File names and tool names that look like domains, e.g. "next.js" or "app.py".
const NOT_TLDS = new Set([
  "js",
  "ts",
  "jsx",
  "tsx",
  "py",
  "php",
  "rb",
  "go",
  "rs",
  "json",
  "yml",
  "yaml",
  "toml",
  "md",
  "txt",
  "sh",
  "env",
  "lock",
  "html",
  "css",
]);
const GIT_HOSTS = new Set(["github.com", "gitlab.com", "www.github.com"]);
// Words after "app" that are not names, e.g. "my app is on GitHub".
const NOT_NAMES = new Set([
  "is",
  "on",
  "in",
  "at",
  "to",
  "for",
  "with",
  "that",
  "which",
  "uses",
  "needs",
  "and",
  "online",
  "called",
  "named",
  "the",
  "a",
  "an",
  "it",
]);

function findDomain(text: string) {
  for (const match of text.matchAll(DOMAIN)) {
    const domain = (match[1] ?? "").toLowerCase().replace(/^www\./, "");
    const tld = domain.split(".").at(-1) ?? "";
    const start = match.index;
    const before = text.slice(Math.max(0, start - 3), start);
    // Part of an email address or of a URL path such as a repository.
    if (before.endsWith("@")) continue;
    if (before.endsWith("/") && before !== "://") continue;
    if (GIT_HOSTS.has(domain) || NOT_TLDS.has(tld)) continue;
    return domain;
  }
  return null;
}

function findName(text: string) {
  for (const pattern of NAME_PATTERNS) {
    for (const match of text.matchAll(pattern)) {
      const word = match[1] ?? "";
      if (NOT_NAMES.has(word.toLowerCase())) continue;
      // "called combobulator.app" names the domain, so keep the first label.
      const slug = toAppSlug(word.split(".")[0] ?? "");
      if (slug) return slug;
    }
  }
  return null;
}

function firstOf<T extends string>(text: string, options: [RegExp, T][]) {
  let best: { index: number; value: T } | null = null;
  for (const [pattern, value] of options) {
    const index = text.search(pattern);
    if (index >= 0 && (!best || index < best.index)) best = { index, value };
  }
  return best?.value ?? null;
}

export function parseLaunchPrompt(text: string): LaunchRequest {
  const repoMatch = REPO_URL.exec(text);
  const repo = repoMatch
    ? `${repoMatch[2]}/${(repoMatch[3] ?? "").replace(/\.git$/i, "")}`
    : null;
  const domain = findDomain(text);
  const noDatabase = /\b(no|without( a)?)\s+(database|db)\b/i.test(text);

  const appName =
    findName(text) ??
    (repo ? toAppSlug(repo.split("/")[1] ?? "") : null) ??
    (domain ? toAppSlug(domain.split(".")[0] ?? "") : null) ??
    DEFAULT_APP_NAME;

  return {
    appName: appName || DEFAULT_APP_NAME,
    database: noDatabase
      ? null
      : firstOf<"postgres" | "mysql">(text, [
          [/\b(postgres(ql)?|pg)\b/i, "postgres"],
          [/\b(mysql|mariadb)\b/i, "mysql"],
        ]),
    domain,
    gitProvider: firstOf<"github" | "gitlab">(text, [
      [/github/i, "github"],
      [/gitlab/i, "gitlab"],
    ]),
    repo,
  };
}
