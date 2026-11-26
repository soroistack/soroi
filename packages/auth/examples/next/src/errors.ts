import type { AuthError } from "@kaaarel/auth/errors";

const text: Partial<Record<AuthError, string>> = {
  invalid_credentials: "Wrong e-mail or password.",
  email_not_verified: "Confirm your e-mail. We sent a new link.",
  invalid_token: "The link is not valid.",
  link_expired: "The link is too old.",
  rate_limited: "Too many attempts. Try again later.",
  weak_password: "Use at least 10 characters.",
  reauth_required: "Sign in again to do this.",
  forbidden_origin: "Request from another site.",
  oauth_denied: "Google sign-in was cancelled.",
  oauth_failed: "Google sign-in failed.",
};

export const describe = (error: string) => `${text[error as AuthError] ?? "Something went wrong."} (${error})`;
