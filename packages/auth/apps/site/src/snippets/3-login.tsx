import type { AuthError } from "@kaaarel/auth/errors";

const text: Partial<Record<AuthError, string>> = {
  invalid_credentials: "Wrong e-mail or password.",
  email_not_verified: "Confirm your e-mail. We sent a new link.",
  rate_limited: "Too many attempts. Try again later.",
};

// after the call to your POST handler:
if (result.ok) location.assign(result.redirectTo); // "/app", or the two-factor page
else showError(text[result.error] ?? "Something went wrong.");
