import { appUrl } from "@soroi/suite/urls";
import { SOROI_DOMAIN as domain } from "~/platform/suite-domain";

// Sign-in, sign-up and new workspaces live in the Soroi Account app.

export function accountUrl(path: string) {
  return appUrl("account", domain, path);
}

/** The account login page, sending the user back to this page of Analytics afterwards. */
export function accountLoginUrl(href: string) {
  const back = new URL(href, appUrl("analytics", domain)).toString();
  return accountUrl(`/login?next=${encodeURIComponent(back)}`);
}
