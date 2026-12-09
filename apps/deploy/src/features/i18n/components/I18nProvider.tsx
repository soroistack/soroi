import type { UiText } from "@soroi/ui";
import type { ReactNode } from "react";
import type { Locale } from "~/features/i18n/locales";
import type { MessageKey } from "~/features/i18n/messages";
import { UI_TEXT, UiTextProvider } from "@soroi/ui";
import { useMemo } from "react";
import { LocaleContext } from "~/features/i18n/i18n-context";
import { createTranslator } from "~/features/i18n/translator";

// The shared shell from @soroi/ui reads its words from the `suite` section.
function uiText(locale: Locale) {
  const t = createTranslator(locale);
  return Object.fromEntries(
    Object.keys(UI_TEXT).map((key) => [
      key,
      t.source(`suite.${key}` as MessageKey),
    ]),
  ) as UiText;
}

export function I18nProvider({
  locale,
  children,
}: {
  locale: Locale;
  children: ReactNode;
}) {
  const text = useMemo(() => uiText(locale), [locale]);
  return (
    <LocaleContext value={locale}>
      <UiTextProvider text={text}>{children}</UiTextProvider>
    </LocaleContext>
  );
}
