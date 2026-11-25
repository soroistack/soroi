import type { Access, OAuthMethod, PasswordMethod } from "./types.js";

/** Google sign-in. Redirect URI: `<url>/auth/google/callback`. */
export function google(
  clientId: string | undefined,
  clientSecret: string | undefined,
  options: { scopes?: string[]; prompt?: string } = {},
): OAuthMethod {
  return { kind: "oauth", id: "google", clientId: clientId ?? "", clientSecret: clientSecret ?? "", ...options };
}

/** GitHub sign-in. Callback URL: `<url>/auth/github/callback`. */
export function github(
  clientId: string | undefined,
  clientSecret: string | undefined,
  options: { scopes?: string[] } = {},
): OAuthMethod {
  return { kind: "oauth", id: "github", clientId: clientId ?? "", clientSecret: clientSecret ?? "", ...options };
}

export function password(options: Partial<Omit<PasswordMethod, "kind">> = {}): PasswordMethod {
  return { kind: "password", verifyEmail: options.verifyEmail ?? true, minLength: options.minLength ?? 10, ...options };
}

/**
 * Allows only the listed e-mails. An entry that starts with "@" allows a whole domain.
 * Accepts an array or a comma-separated string, e.g. `allowlist(env.ADMIN_EMAILS)`.
 */
export function allowlist(entries: string | readonly string[] | undefined): Access {
  const list = (typeof entries === "string" ? entries.split(",") : (entries ?? []))
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  return (email) => list.some((entry) => (entry.startsWith("@") ? email.endsWith(entry) : email === entry));
}
