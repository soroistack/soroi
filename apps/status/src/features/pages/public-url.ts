import { appUrl } from "@soroi/suite/urls";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function publicPageUrl(slug: string) {
  return appUrl("status", SOROI_DOMAIN, `/${slug}`);
}

export function badgeUrl(slug: string) {
  return appUrl("status", SOROI_DOMAIN, `/badge/${slug}`);
}
