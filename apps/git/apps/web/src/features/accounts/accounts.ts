import { z } from "zod/v4";

export const PASSWORD_MIN_LENGTH = 8;
export const USERNAME_MAX_LENGTH = 39;

const slugPattern = /^[a-z0-9][a-z0-9-]{0,38}$/;

// These names collide with top-level routes.
const reservedSlugs = new Set([
  "api",
  "assets",
  "login",
  "logout",
  "signup",
  "new",
  "settings",
  "admin",
  "explore",
  "download",
  "mcp",
  "health",
  "static",
  "internal",
  "favicon.ico",
]);

export function validUsername(slug: string) {
  return slugPattern.test(slug) && !reservedSlugs.has(slug);
}

export const messages = {
  badUsername:
    "Username can use a to z, 0 to 9 and dashes, up to 39 characters",
  badEmail: "Enter a valid email",
  shortPassword: `Password needs at least ${PASSWORD_MIN_LENGTH} characters`,
  usernameTaken: "That username is taken",
  emailTaken: "That email already has an account",
  wrongLogin: "Wrong username or password",
  signupClosed: "Sign up is closed",
  confirmSignIn:
    "Your last sign-in was over 15 minutes ago. Reload this page and confirm that it is you.",
  suiteAccounts: "Soroi Account makes accounts on this server",
  suitePassword:
    "Git over HTTPS takes an access token here, not a password. Make one in Settings, Access tokens.",
};

export const signupInput = z.object({
  username: z.string().transform((value) => value.trim().toLowerCase()),
  email: z.string().transform((value) => value.trim()),
  password: z.string(),
});

export type SignupInput = z.infer<typeof signupInput>;

export const loginInput = z.object({
  login: z.string().transform((value) => value.trim()),
  password: z.string(),
  next: z.string().optional(),
});

// Only same-site paths, so a login link cannot send someone to another site.
export function safeNextPath(next: string | undefined) {
  if (!next || !/^\/(?!\/)[^\\\p{Cc}]*$/u.test(next)) return "/";
  return next;
}

export type Theme = "system" | "light" | "dark";

export interface Viewer {
  id: string;
  username: string;
  email: string;
  isAdmin: boolean;
  theme: Theme;
}

// A username from an OIDC login: the preferred username, else the email's local part, as a slug.
export function usernameFromClaims(preferred: string, email: string) {
  const raw = preferred || (email.split("@")[0] ?? "");
  const slug = raw
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30)
    .replace(/-+$/, "");
  return slug || "user";
}

// The login page shows only these codes, never text from the link.
export const loginErrors: Record<string, string> = {
  expired: "The login took too long. Try again.",
  refused: "The login provider refused the login.",
  state: "The login could not be checked. Try again.",
  exchange: "The login provider did not confirm the login.",
  account: "Could not log in with this account.",
  session: "Could not start a session.",
  closed:
    "This account is new here, and sign-up is closed on this server. Ask an admin to add you.",
};
