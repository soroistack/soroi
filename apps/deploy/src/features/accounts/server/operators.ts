import { env } from "~/platform/env";

// Operators run the Orbit platform itself: the Hetzner project pool, workspaces and abuse handling.
export function isOperator(user: { email: string; emailVerified: boolean }) {
  return (
    user.emailVerified &&
    env.OPERATOR_EMAILS.some(
      (email) => email.toLowerCase() === user.email.toLowerCase(),
    )
  );
}
