import type { Locale } from "~/features/i18n/locales";
import type { MessageValues } from "~/features/i18n/message-format";
import type { MessageKey } from "~/features/i18n/messages";
import { formatMessage } from "~/features/i18n/message-format";
import { englishMessages, messagesFor } from "~/features/i18n/messages";

export type { MessageKey } from "~/features/i18n/messages";

export interface Translate {
  (key: MessageKey, values?: MessageValues): string;
  locale: Locale;
  // The raw text, for t.rich() and checks.
  source: (key: MessageKey) => string;
}

// A missing text falls back to English, and a missing key shows the key, so a gap never blanks the UI.
export function createTranslator(locale: Locale): Translate {
  const messages = messagesFor(locale);
  const english = englishMessages();
  const source = (key: MessageKey) =>
    messages.get(key) ?? english.get(key) ?? key;
  const t = ((key: MessageKey, values?: MessageValues) => {
    const text = source(key);
    const usable = messages.has(key) ? locale : "en";
    return formatMessage(text, usable, values);
  }) as Translate;
  t.locale = locale;
  t.source = source;
  return t;
}
