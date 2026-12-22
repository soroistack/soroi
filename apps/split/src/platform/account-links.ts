import { appUrl } from "@soroi/suite/urls";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

// Sign-in, sign-up, invites and new workspaces live in the Soroi Account app.
export function accountUrl(path: string) {
  return appUrl("account", SOROI_DOMAIN, path);
}

const comeBackTo = (href: string) =>
  encodeURIComponent(new URL(href, appUrl("split", SOROI_DOMAIN)).toString());

/** The account login page, sending the user back to this page of Split afterwards. */
export function accountLoginUrl(href: string) {
  return accountUrl(`/login?next=${comeBackTo(href)}`);
}

/** The sign-up page of Soroi Account. After sign-up the person comes back to this page of Split. */
export function accountSignupUrl(href: string) {
  return accountUrl(`/signup?next=${comeBackTo(href)}`);
}
