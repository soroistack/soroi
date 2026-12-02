// Shared by the server and the translate CLI. No imports: the CLI bundles this file as is.

export interface ExportedKey {
  key: string;
  description: string;
  values: Record<string, string>;
}

export interface ExportResponse {
  project: { slug: string; name: string; sourceLocale: string };
  locales: string[];
  // The branch laid over main, or null for main.
  branch: string | null;
  keys: ExportedKey[];
  latestChange: { number: number; createdAt: string } | null;
}

export interface UpsertKey {
  key: string;
  description?: string;
  values?: Record<string, string>;
}

export interface UpsertResponse {
  changeNumber: number | null;
  keysCreated: number;
  valuesChanged: number;
  // Texts that differ from the app and were left alone, because the app is the source of truth.
  conflicts: { key: string; locale: string; local: string; remote: string }[];
}

export interface BranchSummary {
  name: string;
  // The branch it was made from. Null is main.
  parent: string | null;
  createdAt: string;
  mergedAt: string | null;
  mergeChangeNumber: number | null;
  texts: number;
  newKeys: number;
  conflicts: number;
}

export interface MergeConflict {
  key: string;
  locale: string;
  source: string | null;
  target: string | null;
}

export type FileFormat = "nested" | "flat";

type JsonTree = { [key: string]: string | JsonTree };

export function nest(flat: Record<string, string>): JsonTree {
  const root: JsonTree = {};
  for (const key of Object.keys(flat).sort()) {
    const parts = key.split(".");
    let node = root;
    for (const part of parts.slice(0, -1)) {
      const next = node[part];
      if (typeof next === "string") {
        throw new Error(
          `"${key}" needs "${part}" to be a group, but it is a text.`,
        );
      }
      node = next ?? (node[part] = {});
    }
    const last = parts.at(-1) ?? key;
    if (typeof node[last] === "object") {
      throw new Error(`"${key}" is a text and a group at once.`);
    }
    node[last] = flat[key] ?? "";
  }
  return root;
}

// Numbers and booleans become strings. Arrays and nulls are skipped and reported.
export function flatten(
  tree: unknown,
  prefix = "",
  out: Record<string, string> = {},
  skipped: string[] = [],
) {
  if (tree === null || typeof tree !== "object" || Array.isArray(tree)) {
    if (prefix) skipped.push(prefix);
    return { values: out, skipped };
  }
  for (const [part, child] of Object.entries(tree)) {
    const key = prefix ? `${prefix}.${part}` : part;
    if (typeof child === "string") out[key] = child;
    else if (typeof child === "number" || typeof child === "boolean")
      out[key] = String(child);
    else if (child && typeof child === "object" && !Array.isArray(child))
      flatten(child, key, out, skipped);
    else skipped.push(key);
  }
  return { values: out, skipped };
}

function sortTree(value: unknown): unknown {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    return value;
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, sortTree((value as Record<string, unknown>)[key])]),
  );
}

// Sorted keys and a trailing newline, so a pull without changes leaves the files byte for byte.
export function stringifyLocaleFile(
  values: Record<string, string>,
  format: FileFormat,
) {
  const tree = format === "nested" ? nest(values) : values;
  return `${JSON.stringify(sortTree(tree), null, 2)}\n`;
}

export function valuesForLocale(keys: ExportedKey[], locale: string) {
  const values: Record<string, string> = {};
  for (const key of keys) {
    const text = key.values[locale];
    if (text !== undefined) values[key.key] = text;
  }
  return values;
}

export interface LocaleDiff {
  added: string[];
  removed: string[];
  changed: string[];
}

// What a pull would do to a local file: `remote` is the app, `local` is the file.
export function diffValues(
  local: Record<string, string>,
  remote: Record<string, string>,
): LocaleDiff {
  const added = Object.keys(remote).filter((key) => !(key in local));
  const removed = Object.keys(local).filter((key) => !(key in remote));
  const changed = Object.keys(remote).filter(
    (key) => key in local && local[key] !== remote[key],
  );
  return {
    added: added.sort(),
    removed: removed.sort(),
    changed: changed.sort(),
  };
}

export function isEmptyDiff(diff: LocaleDiff) {
  return diff.added.length + diff.removed.length + diff.changed.length === 0;
}

export function localeFilePath(pattern: string, locale: string) {
  return pattern.replaceAll("{locale}", locale);
}
