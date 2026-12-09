import type { ReactNode } from "react";
import type { Locale } from "~/features/i18n/locales";
import { LocaleContext } from "~/features/i18n/i18n-context";

export function I18nProvider({
  locale,
  children,
}: {
  locale: Locale;
  children: ReactNode;
}) {
  return <LocaleContext value={locale}>{children}</LocaleContext>;
}
