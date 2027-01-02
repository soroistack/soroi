import { appUrl } from "@soroi/suite/urls";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function accountUrl(path: string) {
  return appUrl("account", SOROI_DOMAIN, path);
}

export function accountLoginUrl(href: string) {
  const back = new URL(href, appUrl("newsletters", SOROI_DOMAIN)).toString();
  return accountUrl(`/login?next=${encodeURIComponent(back)}`);
}
