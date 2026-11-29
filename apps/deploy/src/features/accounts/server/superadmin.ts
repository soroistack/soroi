// The platform owner. Only this person gets the superadmin panel (/admin).
// It is a constant on purpose: no env variable or UI can add another superadmin.
export const SUPERADMIN_EMAIL = "kaareloun@gmail.com";

export type SuperadminAccess = { ok: true; devBypass: boolean } | { ok: false };

// Pure, so tests can check every case. operator-role.ts passes the env in.
// `method` is how the Soroi session signed in ("google", "password", "github", "token", …).
export function superadminAccess(input: {
  user: { email: string; emailVerified: boolean } | null;
  session: { method: string } | null;
  appEnv: string;
}): SuperadminAccess {
  const { user, session } = input;
  if (!user || !session || !user.emailVerified) return { ok: false };
  if (user.email.toLowerCase() !== SUPERADMIN_EMAIL) return { ok: false };
  // A password, GitHub or API token session for the same email does not count. Google must vouch for it.
  if (session.method === "google") return { ok: true, devBypass: false };
  // Local Account setups often have no Google keys, so development accepts any browser sign-in.
  return input.appEnv === "development" && session.method !== "token"
    ? { ok: true, devBypass: true }
    : { ok: false };
}
