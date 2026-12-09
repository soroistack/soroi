import { LOCALES, SOURCE_LOCALE } from "~/features/i18n/locales";
import { registerMessages } from "~/features/i18n/messages";

export { translateMessage as translateServerMessage } from "~/features/i18n/message-catalog";

// The server holds every language: errors and e-mails go out in each person's own.
const files = import.meta.glob<{ default: Record<string, never> }>(
  "../../../locales/*.json",
  { eager: true },
);
for (const { code } of LOCALES) {
  const file = files[`../../../locales/${code}.json`];
  if (file && code !== SOURCE_LOCALE) registerMessages(code, file.default);
}
