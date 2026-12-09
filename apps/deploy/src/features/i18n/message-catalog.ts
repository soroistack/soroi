import type { Locale } from "~/features/i18n/locales";
import type { MessageKey } from "~/features/i18n/messages";
import { SOURCE_LOCALE } from "~/features/i18n/locales";
import { englishMessages } from "~/features/i18n/messages";
import { createTranslator } from "~/features/i18n/translator";
import { useLocale } from "~/features/i18n/use-t";

// Server messages keep their English text in code, like gettext: MCP agents and logs read it as is.
// The `errors` section of en.json maps each English text (with {placeholders}) to a key, and
// translateMessage() swaps a message for the person's language on the way out.
interface Template {
  key: MessageKey;
  pattern: RegExp;
  names: string[];
}

let exact: Map<string, MessageKey> | null = null;
let templates: Template[] = [];

function escape(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function index() {
  if (exact) return exact;
  exact = new Map();
  templates = [];
  for (const [key, english] of englishMessages()) {
    if (!key.startsWith("errors.")) continue;
    const names = [...english.matchAll(/\{([A-Za-z0-9_]+)\}/g)].map(
      (match) => match[1] ?? "",
    );
    if (names.length === 0) {
      exact.set(english, key as MessageKey);
      continue;
    }
    const pattern = new RegExp(
      `^${english
        .split(/\{[A-Za-z0-9_]+\}/)
        .map(escape)
        .join("(.+?)")}$`,
      "s",
    );
    templates.push({ key: key as MessageKey, pattern, names });
  }
  // Longer templates first, so "Server {name} not found." wins over "{message}".
  templates.sort((a, b) => b.pattern.source.length - a.pattern.source.length);
  return exact;
}

export function translateMessage(
  locale: Locale,
  message: string,
): string {
  if (locale === SOURCE_LOCALE) return message;
  const t = createTranslator(locale);
  const key = index().get(message);
  if (key) return t(key);
  for (const template of templates) {
    const match = template.pattern.exec(message);
    if (!match) continue;
    const values: Record<string, string> = Object.fromEntries(
      template.names.map((name, position) => [
        name,
        nestedMessage(locale, match[position + 1] ?? "", message),
      ]),
    );
    return t(template.key, values);
  }
  return message;
}

// A placeholder may hold another server message, e.g. "{reason} Your card was refunded."
function nestedMessage(locale: Locale, value: string, outer: string): string {
  return value.length < outer.length
    ? translateMessage(locale, value)
    : value;
}

// Form checks in shared code return English too; the UI shows them through this.
export function useMessage() {
  const locale = useLocale();
  return (message: string) => translateMessage(locale, message);
}
