import { existsSync } from "node:fs";
import { glob, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { parseArgs } from "node:util";

// The translate CLI. Runs on Node 22+ or Bun, with no dependencies.
// Soroi Translate serves the built file at /cli/translate.mjs.
import type {
  BranchSummary,
  ExportResponse,
  FileFormat,
  LocaleDiff,
  MergeConflict,
  UpsertKey,
  UpsertResponse,
} from "../src/features/sync/sync-format";
import {
  diffValues,
  flatten,
  isEmptyDiff,
  localeFilePath,
  stringifyLocaleFile,
  valuesForLocale,
} from "../src/features/sync/sync-format";

const CONFIG_FILE = "translate.config.json";

interface Config {
  url: string;
  project: string;
  // Path of each language file, with {locale} in it, e.g. src/locales/{locale}.json
  files: string;
  format: FileFormat;
  // Optional: find keys used in the code, so `check` fails on keys the app does not have.
  scan?: { include: string[]; pattern: string };
}

const HELP = `translate: sync this repo's language files with Soroi Translate

  translate init --url <copydeck url> --project <slug> [--files src/locales/{locale}.json] [--flat]
  translate pull [--branch <name>]             write the language files from Soroi Translate
  translate push [-m "<why>"] [--branch <name>] [--overwrite]
                                               send new keys and texts from the files to Soroi Translate
  translate check [--branch <name>] [--allow-missing]
                                               fail when the files are behind Soroi Translate or texts are missing
  translate branches                           list the branches
  translate branch <name> [--from <branch>]    create a branch from main or another branch
  translate merge <branch> [--into <branch>] [-m "<why>"] [--take <branch>]
                                               merge a branch into its parent, or into any branch or main;
                                               merge main into a branch to bring it up to date;
                                               --take names the side every conflict keeps
  translate changes [--branch <name>]          show the latest changes

Without --branch, every command works on main. TRANSLATE_BRANCH sets a default branch,
e.g. in a feature branch's CI. A branch keeps its texts off main until someone merges it.
The token comes from TRANSLATE_TOKEN, or from a TRANSLATE_TOKEN line in .env or .env.local.
Add --dry-run to pull and push to see what would change.`;

// A failure the person can fix. main() prints only its message, without a stack trace.
function fail(message: string): never {
  throw Object.assign(new Error(message), { expected: true });
}

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

function findConfigDir(start: string) {
  let dir = resolve(start);
  for (;;) {
    if (existsSync(join(dir, CONFIG_FILE))) return dir;
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

async function loadConfig() {
  const dir = findConfigDir(process.cwd());
  if (!dir)
    fail(
      `No ${CONFIG_FILE} found. Run: translate init --url <copydeck url> --project <slug>`,
    );
  const config = JSON.parse(
    await readFile(join(dir, CONFIG_FILE), "utf8"),
  ) as Config;
  if (!config.url || !config.project || !config.files)
    fail(`${CONFIG_FILE} needs url, project and files.`);
  return { dir, config: { ...config, format: config.format ?? "nested" } };
}

async function readToken(dir: string) {
  const fromEnv = process.env.TRANSLATE_TOKEN;
  if (fromEnv) return fromEnv;
  for (const name of [".env.local", ".env"]) {
    const path = join(dir, name);
    if (!existsSync(path)) continue;
    const match = /^TRANSLATE_TOKEN\s*=\s*["']?([^"'\s]+)/m.exec(
      await readFile(path, "utf8"),
    );
    if (match?.[1]) return match[1];
  }
  fail(
    "No token. Create one in Soroi Translate (project settings) and set TRANSLATE_TOKEN.",
  );
}

async function api<T>(
  config: Config,
  token: string,
  path: string,
  body?: unknown,
): Promise<T> {
  const response = await fetch(
    `${config.url.replace(/\/$/, "")}/api/v1/${path}`,
    {
      method: body === undefined ? "GET" : "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
  );
  const data = (await response.json().catch(() => ({}))) as T & {
    error?: string;
  };
  if (!response.ok)
    fail(
      `Soroi Translate said ${response.status}: ${data.error ?? response.statusText}`,
    );
  return data;
}

async function readLocaleFile(dir: string, config: Config, locale: string) {
  const path = join(dir, localeFilePath(config.files, locale));
  if (!existsSync(path))
    return { path, values: {} as Record<string, string>, exists: false };
  const { values, skipped } = flatten(JSON.parse(await readFile(path, "utf8")));
  if (skipped.length > 0) {
    console.warn(
      `${relative(process.cwd(), path)}: skipped ${skipped.length} non-text values (${skipped.slice(0, 3).join(", ")})`,
    );
  }
  return { path, values, exists: true };
}

function describeDiff(diff: LocaleDiff) {
  const parts = [
    diff.added.length && `${diff.added.length} added`,
    diff.changed.length && `${diff.changed.length} changed`,
    diff.removed.length && `${diff.removed.length} removed`,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : "up to date";
}

type Flags = Record<string, string | boolean | undefined>;

// Null means main.
function branchOf(flags: Flags) {
  const name =
    typeof flags.branch === "string"
      ? flags.branch
      : process.env.TRANSLATE_BRANCH;
  return name && name !== "main" ? name : null;
}

async function exportFrom(
  config: Config,
  token: string,
  branch: string | null,
) {
  const query = branch ? `?${new URLSearchParams({ branch })}` : "";
  return api<ExportResponse>(config, token, `export${query}`);
}

async function init(flags: Record<string, string | boolean | undefined>) {
  const url =
    typeof flags.url === "string"
      ? flags.url
      : fail("Give --url, e.g. https://copydeck.example.com");
  const project =
    typeof flags.project === "string"
      ? flags.project
      : fail("Give --project <slug>.");
  const files =
    typeof flags.files === "string" ? flags.files : "src/locales/{locale}.json";
  if (!files.includes("{locale}"))
    fail("--files must contain {locale}, e.g. src/locales/{locale}.json");
  const config: Config = {
    url: url.replace(/\/$/, ""),
    project,
    files,
    format: flags.flat ? "flat" : "nested",
  };
  await writeFile(CONFIG_FILE, `${JSON.stringify(config, null, 2)}\n`);
  console.log(
    `Wrote ${CONFIG_FILE}. Next: set TRANSLATE_TOKEN, then run translate pull.`,
  );
}

async function pull(flags: Record<string, string | boolean | undefined>) {
  const { dir, config } = await loadConfig();
  const token = await readToken(dir);
  const remote = await exportFrom(config, token, branchOf(flags));
  for (const locale of remote.locales) {
    const local = await readLocaleFile(dir, config, locale);
    const values = valuesForLocale(remote.keys, locale);
    const diff = diffValues(local.values, values);
    const label = relative(process.cwd(), local.path);
    if (isEmptyDiff(diff) && local.exists) {
      console.log(`${label}: up to date`);
      continue;
    }
    if (!flags["dry-run"]) {
      await mkdir(dirname(local.path), { recursive: true });
      await writeFile(local.path, stringifyLocaleFile(values, config.format));
    }
    console.log(`${label}: ${describeDiff(diff)}`);
  }
  const latest = remote.latestChange
    ? ` (latest change #${remote.latestChange.number})`
    : "";
  console.log(
    `${flags["dry-run"] ? "Dry run, nothing written. Compared with" : "Pulled"} ${remote.project.name}${remote.branch ? ` on branch ${remote.branch}` : ""}${latest}.`,
  );
}

async function push(flags: Record<string, string | boolean | undefined>) {
  const { dir, config } = await loadConfig();
  const token = await readToken(dir);
  const branch = branchOf(flags);
  const remote = await exportFrom(config, token, branch);
  const remoteByKey = new Map(remote.keys.map((key) => [key.key, key.values]));

  const keys = new Map<string, UpsertKey>();
  for (const locale of remote.locales) {
    const local = await readLocaleFile(dir, config, locale);
    for (const [key, value] of Object.entries(local.values)) {
      if (value === "" || remoteByKey.get(key)?.[locale] === value) continue;
      const entry = keys.get(key) ?? { key, values: {} };
      entry.values = { ...entry.values, [locale]: value };
      keys.set(key, entry);
    }
  }
  if (keys.size === 0) {
    console.log(
      "Nothing to push. The files hold nothing Soroi Translate does not have.",
    );
    return;
  }
  if (flags["dry-run"]) {
    const added = [...keys.keys()].filter((key) => !remoteByKey.has(key));
    console.log(
      `Would send ${plural(keys.size, "key")} (${added.length} new): ${[...keys.keys()].slice(0, 10).join(", ")}`,
    );
    return;
  }
  const message = typeof flags.message === "string" ? flags.message : undefined;
  const result = await api<UpsertResponse>(config, token, "keys", {
    message,
    overwrite: Boolean(flags.overwrite),
    branch: branch ?? undefined,
    keys: [...keys.values()],
  });
  console.log(
    result.changeNumber === null
      ? "Nothing changed in Soroi Translate."
      : `Change #${result.changeNumber}${branch ? ` on branch ${branch}` : ""}: ${plural(result.keysCreated, "new key")}, ${plural(result.valuesChanged, "text")}.`,
  );
  if (result.conflicts.length > 0) {
    console.log(
      `\n${plural(result.conflicts.length, "text")} in the files ${result.conflicts.length === 1 ? "differs" : "differ"} from Soroi Translate and stayed as they are in Soroi Translate:`,
    );
    for (const conflict of result.conflicts.slice(0, 20)) {
      console.log(
        `  ${conflict.key} [${conflict.locale}]\n    file:     ${conflict.local}\n    copydeck: ${conflict.remote}`,
      );
    }
    console.log(
      "\nRun translate pull to take Soroi Translate's texts, or push with --overwrite to replace them.",
    );
  }
}

async function scanKeys(dir: string, scan: NonNullable<Config["scan"]>) {
  const pattern = new RegExp(scan.pattern, "g");
  const found = new Map<string, string>();
  for (const include of scan.include) {
    for await (const file of glob(include, { cwd: dir })) {
      const source = await readFile(join(dir, file), "utf8");
      for (const match of source.matchAll(pattern)) {
        const key = match[1];
        if (key && !found.has(key)) found.set(key, file);
      }
    }
  }
  return found;
}

async function check(flags: Record<string, string | boolean | undefined>) {
  const { dir, config } = await loadConfig();
  const token = await readToken(dir);
  const remote = await exportFrom(config, token, branchOf(flags));
  const problems: string[] = [];

  for (const locale of remote.locales) {
    const local = await readLocaleFile(dir, config, locale);
    const diff = diffValues(local.values, valuesForLocale(remote.keys, locale));
    if (!isEmptyDiff(diff)) {
      problems.push(
        `${relative(process.cwd(), local.path)} is behind Soroi Translate: ${describeDiff(diff)}. Run translate pull.`,
      );
    }
  }

  if (!flags["allow-missing"]) {
    for (const locale of remote.locales) {
      const missing = remote.keys
        .filter((key) => key.values[locale] === undefined)
        .map((key) => key.key);
      if (missing.length > 0) {
        problems.push(
          `${plural(missing.length, "key")} with no ${locale} text: ${missing.slice(0, 5).join(", ")}${missing.length > 5 ? ", …" : ""}`,
        );
      }
    }
  }

  if (config.scan) {
    const known = new Set(remote.keys.map((key) => key.key));
    const used = await scanKeys(dir, config.scan);
    const unknown = [...used].filter(([key]) => !known.has(key));
    for (const [key, file] of unknown.slice(0, 20))
      problems.push(
        `${file} uses "${key}", which Soroi Translate does not have.`,
      );
  }

  if (problems.length > 0) {
    for (const problem of problems) console.error(`✗ ${problem}`);
    process.exitCode = 1;
    return;
  }
  console.log(
    `✓ ${remote.keys.length} keys in ${remote.locales.length} languages match Soroi Translate${remote.branch ? ` (branch ${remote.branch})` : ""}.`,
  );
}

async function branches() {
  const { dir, config } = await loadConfig();
  const token = await readToken(dir);
  const result = await api<{ branches: BranchSummary[] }>(
    config,
    token,
    "branches",
  );
  if (result.branches.length === 0) {
    console.log("No branches. Create one with translate branch <name>.");
    return;
  }
  for (const branch of result.branches) {
    const parent = branch.parent ?? "main";
    const state = branch.mergedAt
      ? `merged${branch.mergeChangeNumber ? ` in #${branch.mergeChangeNumber}` : ""}`
      : branch.conflicts > 0
        ? `${plural(branch.conflicts, "conflict")} with ${parent}`
        : "open";
    console.log(
      `${branch.name.padEnd(28)} from ${parent.padEnd(20)} ${plural(branch.texts, "text")}, ${plural(branch.newKeys, "new key")}  ${state}`,
    );
  }
}

async function createBranch(name: string | undefined, flags: Flags) {
  if (!name) fail("Name the branch: translate branch <name>");
  const from = typeof flags.from === "string" ? flags.from : undefined;
  const { dir, config } = await loadConfig();
  const token = await readToken(dir);
  await api(config, token, "branches", { name, from });
  console.log(
    `Created branch ${name} from ${from ?? "main"}. Send texts to it with translate push --branch ${name}, read them with translate pull --branch ${name}.`,
  );
}

async function merge(name: string | undefined, flags: Flags) {
  if (!name)
    fail("Name the branch: translate merge <branch> [--into <branch>]");
  const into = typeof flags.into === "string" ? flags.into : undefined;
  const take =
    flags.take === undefined
      ? undefined
      : flags.take === name || flags.take === "source"
        ? "source"
        : flags.take === into || flags.take === "target"
          ? "target"
          : fail(
              `--take is ${name} or ${into ?? "the branch it merges into"}.`,
            );
  const { dir, config } = await loadConfig();
  const token = await readToken(dir);
  const response = await fetch(
    `${config.url.replace(/\/$/, "")}/api/v1/merge`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        source: name,
        target: into,
        message: typeof flags.message === "string" ? flags.message : undefined,
        take,
      }),
    },
  );
  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
    conflicts?: MergeConflict[];
    changeNumber?: number | null;
    texts?: number;
    keys?: number;
    closed?: boolean;
    target?: string;
  };
  if (!response.ok) {
    console.error(data.error ?? `Soroi Translate said ${response.status}.`);
    for (const conflict of data.conflicts ?? []) {
      console.error(
        `  ${conflict.key} [${conflict.locale}]\n    ${name}: ${conflict.source ?? "(empty)"}\n    ${into ?? "target"}: ${conflict.target ?? "(empty)"}`,
      );
    }
    if (data.conflicts?.length)
      console.error(
        `\nPick a side for each in Soroi Translate, or run again with --take ${name} or --take ${into ?? "target"}.`,
      );
    process.exitCode = 1;
    return;
  }
  const target = data.target ?? into ?? "main";
  const pull =
    target === "main" ? "translate pull" : `translate pull --branch ${target}`;
  console.log(
    data.changeNumber
      ? `Merged ${name} into ${target} as change #${data.changeNumber}: ${plural(data.keys ?? 0, "new key")}, ${plural(data.texts ?? 0, "text")}. Run ${pull} to get them.`
      : `Merged ${name} into ${target}. It already had the texts.`,
  );
}

async function changes(flags: Flags) {
  const { dir, config } = await loadConfig();
  const token = await readToken(dir);
  const branch = branchOf(flags);
  const query = branch ? `?${new URLSearchParams({ branch })}` : "";
  const result = await api<{
    changes: {
      number: number;
      message: string;
      authorName: string | null;
      source: string;
      createdAt: string;
      keys: string[];
      branch: string | null;
      mergedBranch: string | null;
    }[];
  }>(config, token, `changes${query}`);
  for (const change of result.changes) {
    const when = `${change.createdAt.slice(0, 16).replace("T", " ")} UTC`;
    const where = change.branch
      ? `  [${change.branch}]`
      : change.mergedBranch
        ? `  [merged ${change.mergedBranch}]`
        : "";
    console.log(
      `#${change.number}  ${when}  ${change.authorName ?? "unknown"} via ${change.source}${where}\n     ${change.message}`,
    );
  }
}

async function main() {
  const { positionals, values: flags } = parseArgs({
    allowPositionals: true,
    options: {
      url: { type: "string" },
      project: { type: "string" },
      files: { type: "string" },
      flat: { type: "boolean" },
      branch: { type: "string", short: "b" },
      take: { type: "string" },
      into: { type: "string" },
      from: { type: "string" },
      message: { type: "string", short: "m" },
      overwrite: { type: "boolean" },
      "allow-missing": { type: "boolean" },
      "dry-run": { type: "boolean" },
      help: { type: "boolean", short: "h" },
    },
  });
  const command = positionals[0];
  if (!command || command === "help" || flags.help) return console.log(HELP);
  const commands: Record<string, (f: typeof flags) => Promise<void>> = {
    init,
    pull,
    push,
    check,
    branches,
    branch: (f) => createBranch(positionals[1], f),
    merge: (f) => merge(positionals[1], f),
    changes,
  };
  const run =
    commands[command] ?? fail(`Unknown command "${command}".\n\n${HELP}`);
  await run(flags);
}

main().catch((error: unknown) => {
  if (error instanceof Error && "expected" in error)
    console.error(error.message);
  else console.error(error);
  process.exitCode = 1;
});
