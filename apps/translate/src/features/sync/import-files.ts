import { flatten } from "~/features/sync/sync-format";

export interface ImportFile {
  name: string;
  locale: string;
  values: Record<string, string>;
  skipped: string[];
}

// "et.json", "en-US.json", "messages_ru.json" and "locales/et/common.json" all name a language.
export function detectLocale(path: string, locales: string[]) {
  const parts = path
    .toLowerCase()
    .replace(/\.json$/, "")
    .split(/[\\/._-]/)
    .reverse();
  for (const part of parts) {
    const found = locales.find((code) => code.toLowerCase() === part);
    if (found) return found;
  }
  return "";
}

export async function readImportFile(
  file: File,
  locales: string[],
): Promise<ImportFile | { name: string; error: string }> {
  const path = file.webkitRelativePath || file.name;
  let tree: unknown;
  try {
    tree = JSON.parse(await file.text());
  } catch {
    return { name: path, error: "is not valid JSON." };
  }
  if (tree === null || typeof tree !== "object" || Array.isArray(tree)) {
    return { name: path, error: "must hold one JSON object." };
  }
  const { values, skipped } = flatten(tree);
  return { name: path, locale: detectLocale(path, locales), values, skipped };
}
