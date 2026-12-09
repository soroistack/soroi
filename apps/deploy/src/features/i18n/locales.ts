// The Baltic, Nordic and EU official languages the message format supports (KAA-8).
export type Locale =
  | "en"
  | "et"
  | "lv"
  | "lt"
  | "fi"
  | "sv"
  | "nb"
  | "da"
  | "de"
  | "nl"
  | "fr"
  | "es"
  | "pt"
  | "it"
  | "pl"
  | "cs"
  | "sk"
  | "sl"
  | "hr"
  | "hu"
  | "ro"
  | "bg"
  | "el"
  | "mt"
  | "ga";

// English only for now. The 24 translations are in git at 86aedbd4; add a file back to offer it.
export const LOCALES: readonly { code: Locale; name: string }[] = [
  { code: "en", name: "English" },
];

export const SOURCE_LOCALE: Locale = "en";

// Shared by every Soroi app on the suite domain, so a later app can read the same choice.
export const LOCALE_COOKIE = "soroi-locale";

const CODES = new Set<string>(LOCALES.map((locale) => locale.code));

export function asLocale(value: string | null | undefined): Locale | null {
  if (!value) return null;
  const base = value.trim().toLowerCase().split(/[-_]/)[0] ?? "";
  return CODES.has(base) ? (base as Locale) : null;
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
