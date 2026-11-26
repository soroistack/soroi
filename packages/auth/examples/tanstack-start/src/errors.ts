import type { AuthError } from "@kaaarel/auth/errors";

const text: Partial<Record<AuthError, string>> = {
  invalid_credentials: "Wrong e-mail or password.",
  email_not_verified: "Confirm your e-mail. We sent a new link.",
  invalid_code: "Wrong code.",
  challenge_expired: "The sign-in timed out. Sign in again.",
  oauth_denied: "Google sign-in was cancelled.",
  oauth_failed: "Google sign-in failed.",
  invalid_token: "The link is not valid.",
  link_expired: "The link is too old.",
  rate_limited: "Too many attempts. Try again later.",
  weak_password: "Use at least 10 characters.",
  invite_email_mismatch: "Sign in with the invited e-mail.",
  forbidden_origin: "Request from another site.",
};

export const describe = (error: AuthError | undefined) => (error ? `${text[error] ?? "Something went wrong."} (${error})` : null);
