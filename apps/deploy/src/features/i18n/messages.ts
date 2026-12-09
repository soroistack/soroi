import type { Locale } from "~/features/i18n/locales";
import { SOURCE_LOCALE } from "~/features/i18n/locales";
import en from "~/locales/en.json";

interface Nested {
  [key: string]: string | Nested;
}

type Leaves<T, Prefix extends string = ""> = {
  [K in keyof T & string]: T[K] extends string
    ? `${Prefix}${K}`
    : Leaves<T[K], `${Prefix}${K}.`>;
}[keyof T & string];

// Every key in en.json. A typo in t("…") fails the type check.
export type MessageKey = Leaves<typeof en>;

export type FlatMessages = ReadonlyMap<string, string>;

export function flattenMessages(
  nested: Nested,
  prefix = "",
  out = new Map<string, string>(),
) {
  for (const [key, value] of Object.entries(nested)) {
    if (typeof value === "string") out.set(`${prefix}${key}`, value);
    else flattenMessages(value, `${prefix}${key}.`, out);
  }
  return out;
}

const loaded = new Map<Locale, FlatMessages>([
  [SOURCE_LOCALE, flattenMessages(en)],
]);

// One chunk per language, so the browser downloads only the one it shows.
const loaders = import.meta.glob<{ default: Nested }>([
  "../../locales/*.json",
  "!../../locales/en.json",
]);

export function registerMessages(locale: Locale, nested: Nested) {
  loaded.set(locale, flattenMessages(nested));
}

export async function loadMessages(locale: Locale) {
  if (loaded.has(locale)) return;
  const load = loaders[`../../locales/${locale}.json`];
  if (!load) return;
  registerMessages(locale, (await load()).default);
}

// English until the language's file has loaded. Root beforeLoad and the client entry load it first.
export function messagesFor(locale: Locale): FlatMessages {
  return loaded.get(locale) ?? englishMessages();
}

export function englishMessages(): FlatMessages {
  const messages = loaded.get(SOURCE_LOCALE);
  if (!messages) throw new Error("English messages are missing");
  return messages;
}
