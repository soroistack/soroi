import type { AuthError } from "@soroi/auth/errors";
import { messages } from "@soroi/auth/errors";

// The package's English text, with plainer words where a form asks only for the password.
export function authMessage(error: AuthError, hasPassword = true) {
  if (error === "invalid_credentials") return "Wrong password.";
  if (error === "reauth_required" && !hasPassword)
    return "Sign out and sign in again, then try this within 15 minutes.";
  if (error === "transfer_ownership_first")
    return "You own a workspace with other people in it. Make someone else its owner on the Workspace page first.";
  return messages.en[error];
}
