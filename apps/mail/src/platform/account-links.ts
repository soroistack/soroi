import { appUrl } from "@soroi/suite/urls";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function accountUrl(path: string) {
  return appUrl("account", SOROI_DOMAIN, path);
}

export function pathOnThisSite(next: string | null) {
  const here = appUrl("mail", SOROI_DOMAIN);
  const url = new URL(next ?? "/", here);
  return url.origin === new URL(here).origin
    ? `${url.pathname}${url.search}${url.hash}`
    : "/";
}

export function unlockUrl(href: string) {
  return appUrl(
    "mail",
    SOROI_DOMAIN,
    `/unlock?next=${encodeURIComponent(href)}`,
  );
}

export function accountLoginUrl(href: string) {
  const back = new URL(href, appUrl("mail", SOROI_DOMAIN)).toString();
  return accountUrl(`/login?next=${encodeURIComponent(back)}`);
}
