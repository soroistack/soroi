import type { OperatorRole } from "~/features/admin/permissions";
import { superadminAccess } from "~/features/accounts/server/superadmin";
import { env } from "~/platform/env";

export interface OperatorAccess {
  role: OperatorRole | null;
  // True when the development bypass let the owner in without Google.
  devBypass: boolean;
}

// Only the superadmin has a role. OPERATOR_EMAILS gives no access: it lists alert email recipients.
export function operatorAccessOf(
  session: {
    user: { email: string; emailVerified: boolean };
    session: { loginMethod?: string | null; loginEmail?: string | null };
  } | null,
): OperatorAccess {
  const access = superadminAccess({
    user: session?.user ?? null,
    session: session?.session ?? null,
    appEnv: env.APP_ENV,
    googleConfigured: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
  });
  return access.ok
    ? { role: "operator", devBypass: access.devBypass }
    : { role: null, devBypass: false };
}
