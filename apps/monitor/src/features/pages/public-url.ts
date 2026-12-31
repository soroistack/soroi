import { suiteApp } from "@soroi/suite/apps";
import { isLocal } from "@soroi/suite/urls";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

// Public pages and badges live on status.<domain>. It is a second domain of this app,
// so customers never see the app's own name in the address.
export function statusOrigin() {
  return isLocal(SOROI_DOMAIN)
    ? `http://status.${SOROI_DOMAIN}:${suiteApp("monitor").devPort}`
    : `https://status.${SOROI_DOMAIN}`;
}

export function publicPageUrl(slug: string) {
  return `${statusOrigin()}/${slug}`;
}

export function badgeUrl(slug: string) {
  return `${statusOrigin()}/badge/${slug}`;
}
