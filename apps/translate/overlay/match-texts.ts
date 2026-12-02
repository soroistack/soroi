// Finds which keys a text on the page came from. Pure, so tests can run it without a browser.

export interface OverlayKey {
  key: string;
  description: string;
  // Main's texts.
  values: Record<string, string>;
  // Branch name → locale → the branch's text.
  branches?: Record<string, Record<string, string>>;
  // Texts the key had before. A page that has not pulled yet still shows them.
  earlier?: Record<string, string[]>;
  // Languages whose text may be out of sync, with the languages that changed after them.
  stale?: Record<string, string[]>;
}

// {name}, {{name}}, %{name}, %s and %d: the placeholder styles of i18next, vue-i18n, rails and printf.
const PLACEHOLDER = /\{\{\s*[\w.-]+\s*\}\}|%\{[\w.-]+\}|\{[\w.-]+\}|%[sd]/g;

export function normalizeText(text: string) {
  return text.replace(/\s+/g, " ").trim();
}

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// "Hello {name}!" → /^Hello (.+?)!$/. Null when the fixed part is too short to tell texts apart.
export function templatePattern(value: string) {
  const text = normalizeText(value);
  const parts = text.split(PLACEHOLDER);
  if (parts.length < 2) return null;
  if (parts.join("").replace(/\s/g, "").length < 3) return null;
  return new RegExp(`^${parts.map(escapeRegExp).join("(.+?)")}$`);
}

function createTier() {
  const exact = new Map<string, Set<string>>();
  const templates: { pattern: RegExp; key: string }[] = [];

  function add(text: string | undefined, key: string) {
    if (!text) return;
    const pattern = templatePattern(text);
    if (pattern) {
      templates.push({ pattern, key });
      return;
    }
    const normalized = normalizeText(text);
    if (!normalized) return;
    const found = exact.get(normalized) ?? new Set<string>();
    found.add(key);
    exact.set(normalized, found);
  }

  function match(normalized: string) {
    const found = new Set(exact.get(normalized));
    for (const template of templates) {
      if (template.pattern.test(normalized)) found.add(template.key);
    }
    return [...found];
  }

  return { add, match };
}

export function createMatcher(keys: OverlayKey[], locale: string) {
  const current = createTier();
  const earlier = createTier();

  // A page may run on main or on any branch (`translate pull --branch`), so all of them match.
  for (const entry of keys) {
    current.add(entry.values[locale], entry.key);
    for (const texts of Object.values(entry.branches ?? {}))
      current.add(texts[locale], entry.key);
    for (const text of entry.earlier?.[locale] ?? [])
      earlier.add(text, entry.key);
  }

  // Earlier texts count only when no current text matches, so an old text never steals another key's.
  return function match(text: string): string[] {
    const normalized = normalizeText(text);
    if (!normalized) return [];
    const found = current.match(normalized);
    return found.length > 0 ? found : earlier.match(normalized);
  };
}

// True when the page shows the key's text on main or a branch, false when it shows an older one.
export function showsCurrentText(
  text: string,
  entry: OverlayKey,
  locale: string,
) {
  const normalized = normalizeText(text);
  const texts = [
    entry.values[locale],
    ...Object.values(entry.branches ?? {}).map((branch) => branch[locale]),
  ];
  return texts.some((value) => {
    if (!value) return false;
    return (
      templatePattern(value)?.test(normalized) ??
      normalizeText(value) === normalized
    );
  });
}

// <html lang="en-GB"> → "en" when the project has "en" but not "en-GB".
export function pickLocale(
  wanted: string | null | undefined,
  locales: string[],
  fallback: string,
) {
  if (!wanted) return fallback;
  const lower = wanted.toLowerCase();
  const exactMatch = locales.find((code) => code.toLowerCase() === lower);
  if (exactMatch) return exactMatch;
  const base = lower.split("-")[0];
  return locales.find((code) => code.toLowerCase() === base) ?? fallback;
}
