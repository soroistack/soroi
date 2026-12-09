import type { Locale } from "~/features/i18n/locales";
import { LOCALE_COOKIE } from "~/features/i18n/locales";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

const ONE_YEAR_S = 365 * 24 * 60 * 60;

// On the suite domain, so every Soroi app can read the same choice. Local hosts get a host cookie.
export function localeCookie(locale: Locale) {
  const domain = SOROI_DOMAIN.includes(".") ? `; domain=${SOROI_DOMAIN}` : "";
  return `${LOCALE_COOKIE}=${locale}; path=/; max-age=${ONE_YEAR_S}; samesite=lax${domain}`;
}
