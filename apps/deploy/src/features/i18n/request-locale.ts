import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import {
  asLocale,
  localeFromHeaders,
  SOURCE_LOCALE,
} from "~/features/i18n/locales";

// The server reads the cookie and Accept-Language. The browser reads what the server put on <html lang>.
export const requestLocale = createIsomorphicFn()
  .server(() => localeFromHeaders(getRequestHeaders()))
  .client(() => asLocale(document.documentElement.lang) ?? SOURCE_LOCALE);
