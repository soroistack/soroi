import type { AuthError } from "@soroi/auth/errors";
import { authMessage } from "~/ui/auth-message";

export const ownAccountMessage = (email: string) =>
  `${email} has its own Soroi account, and Soroi does not merge accounts. To use it here, sign in to that account and delete it, then add the e-mail again. You need a new invite to its workspaces.`;

// What a confirmation link brings back to the page that asked for it.
export function linkMessage(error: AuthError) {
  if (error === "forbidden")
    return "That link belongs to another Soroi account. Sign in to that account, then open the link again.";
  if (error === "email_taken") return ownAccountMessage("This e-mail");
  return authMessage(error);
}
