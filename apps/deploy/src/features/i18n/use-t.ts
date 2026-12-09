import { useContext, useMemo } from "react";
import { createFormat } from "~/features/i18n/format";
import { LocaleContext } from "~/features/i18n/i18n-context";
import { createTranslator } from "~/features/i18n/translator";

export function useLocale() {
  return useContext(LocaleContext);
}

export function useT() {
  const locale = useLocale();
  return useMemo(() => createTranslator(locale), [locale]);
}

// Locale-aware money, numbers, dates and "2 h ago".
export function useFormat() {
  return createFormat(useLocale());
}
