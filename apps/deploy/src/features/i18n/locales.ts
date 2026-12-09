// The Baltic, Nordic and EU official languages (KAA-8). English is the source language.
export const LOCALES = [
  { code: "en", name: "English" },
  { code: "et", name: "Eesti" },
  { code: "lv", name: "Latviešu" },
  { code: "lt", name: "Lietuvių" },
  { code: "fi", name: "Suomi" },
  { code: "sv", name: "Svenska" },
  { code: "nb", name: "Norsk bokmål" },
  { code: "da", name: "Dansk" },
  { code: "de", name: "Deutsch" },
  { code: "nl", name: "Nederlands" },
  { code: "fr", name: "Français" },
  { code: "es", name: "Español" },
  { code: "pt", name: "Português" },
  { code: "it", name: "Italiano" },
  { code: "pl", name: "Polski" },
  { code: "cs", name: "Čeština" },
  { code: "sk", name: "Slovenčina" },
  { code: "sl", name: "Slovenščina" },
  { code: "hr", name: "Hrvatski" },
  { code: "hu", name: "Magyar" },
  { code: "ro", name: "Română" },
  { code: "bg", name: "Български" },
  { code: "el", name: "Ελληνικά" },
  { code: "mt", name: "Malti" },
  { code: "ga", name: "Gaeilge" },
] as const;

export type Locale = (typeof LOCALES)[number]["code"];

export const SOURCE_LOCALE: Locale = "en";

// Shared by every Soroi app on the suite domain, so a later app can read the same choice.
export const LOCALE_COOKIE = "soroi-locale";

const CODES = new Set<string>(LOCALES.map((locale) => locale.code));

// Norwegian browsers may send "no" or "nn"; Bokmål is the written standard most people read.
const ALIASES: Record<string, Locale> = { no: "nb", nn: "nb" };

export function asLocale(value: string | null | undefined): Locale | null {
  if (!value) return null;
  const base = value.trim().toLowerCase().split(/[-_]/)[0] ?? "";
  if (CODES.has(base)) return base as Locale;
  return ALIASES[base] ?? null;
}

// Picks the first supported language from an Accept-Language header, by its q weight.
export function localeFromAcceptLanguage(header: string | null | undefined) {
  if (!header) return null;
  const ranked = header
    .split(",")
    .map((part, index) => {
      const [tag = "", ...params] = part.trim().split(";");
      const q = params
        .map((param) => /^\s*q=([\d.]+)/.exec(param)?.[1])
        .find(Boolean);
      return { tag, q: q ? Number(q) : 1, index };
    })
    .filter((entry) => entry.q > 0)
    .sort((a, b) => b.q - a.q || a.index - b.index);
  for (const entry of ranked) {
    const locale = asLocale(entry.tag);
    if (locale) return locale;
  }
  return null;
}

export function readCookie(
  cookieHeader: string | null | undefined,
  name: string,
) {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

// The picked language wins, then the browser's, then English.
export function resolveLocale(headers: {
  cookie: string | null | undefined;
  acceptLanguage: string | null | undefined;
}): Locale {
  return (
    asLocale(readCookie(headers.cookie, LOCALE_COOKIE)) ??
    localeFromAcceptLanguage(headers.acceptLanguage) ??
    SOURCE_LOCALE
  );
}

export function localeFromHeaders(headers: Headers): Locale {
  return resolveLocale({
    cookie: headers.get("cookie"),
    acceptLanguage: headers.get("accept-language"),
  });
}
