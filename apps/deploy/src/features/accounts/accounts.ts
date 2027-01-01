import { appUrl } from "@soroi/suite/urls";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

// Sign-in, sign-up, profile, sessions and workspace management live in Soroi Account.
export function accountUrl(path: string) {
  return appUrl("account", SOROI_DOMAIN, path);
}

// The Account login page. It sends the person back to `href` (a Deploy path or URL) after sign-in.
export function accountLoginUrl(href: string) {
  const back = new URL(href, appUrl("deploy", SOROI_DOMAIN)).toString();
  return accountUrl(`/login?next=${encodeURIComponent(back)}`);
}

// The Account sign-up page. A new person lands on `href` afterwards, like after a login.
export function accountSignupUrl(href: string) {
  const back = new URL(href, appUrl("deploy", SOROI_DOMAIN)).toString();
  return accountUrl(`/signup?next=${encodeURIComponent(back)}`);
}

// Where Soroi Account confirms it is still the same person, before a sensitive action.
export function accountReauthUrl(href: string) {
  const back = new URL(href, appUrl("deploy", SOROI_DOMAIN)).toString();
  return accountUrl(`/reauth?next=${encodeURIComponent(back)}`);
}

// Where Deploy has Soroi Account confirm the login of this browser. Absolute, so the client
// router leaves the page: /unlock is a server route.
export function unlockUrl(path: string) {
  return appUrl(
    "deploy",
    SOROI_DOMAIN,
    `/unlock?next=${encodeURIComponent(path)}`,
  );
}

// Accepts only same-site paths, so a crafted link cannot send a user to another site after sign-in.
export function safeRedirectPath(value: string | undefined) {
  if (!value?.startsWith("/")) return "/";
  const url = new URL(value, "https://here.invalid");
  return url.origin === "https://here.invalid"
    ? `${url.pathname}${url.search}${url.hash}`
    : "/";
}

// Percent-encodes every character except letters, digits and "-._", so a value survives
// being nested in another URL's query (the landing prompt inside the login `next`).
export function encodeCallbackParam(value: string) {
  return encodeURIComponent(value).replace(
    /[!'()*~]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}
