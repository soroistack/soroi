import { appUrl } from "@soroi/suite/urls";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

// Sign-in, sign-up, invites and new workspaces live in the Soroi Account app.
export function accountUrl(path: string) {
  return appUrl("account", SOROI_DOMAIN, path);
}

/** The account login page, sending the user back to this page of Marketing afterwards. */
export function accountLoginUrl(href: string) {
  const back = new URL(href, appUrl("marketing", SOROI_DOMAIN)).toString();
  return accountUrl(`/login?next=${encodeURIComponent(back)}`);
}
