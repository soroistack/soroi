import type { Locale } from "~/features/i18n/locales";
import { createContext } from "react";
import { SOURCE_LOCALE } from "~/features/i18n/locales";

export const LocaleContext = createContext<Locale>(SOURCE_LOCALE);
