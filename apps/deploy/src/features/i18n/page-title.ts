import type { MessageKey } from "~/features/i18n/messages";
import { requestLocale } from "~/features/i18n/request-locale";
import { createTranslator } from "~/features/i18n/translator";

// Reads the locale itself: route `head` typing breaks when it reads match.context.
export function pageTitle(key: MessageKey) {
  return `${createTranslator(requestLocale())(key)} · Soroi Deploy`;
}
