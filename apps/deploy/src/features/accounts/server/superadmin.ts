// The platform owner. Only this person gets the superadmin panel (/admin).
// It is a constant on purpose: no env variable or UI can add another superadmin.
export const SUPERADMIN_EMAIL = "kaareloun@gmail.com";

export type SuperadminAccess = { ok: true; devBypass: boolean } | { ok: false };

// Pure, so tests can check every case. operator-role.ts passes the env in.
export function superadminAccess(input: {
  user: { email: string; emailVerified: boolean } | null;
  session: { loginMethod?: string | null; loginEmail?: string | null } | null;
  appEnv: string;
  googleConfigured: boolean;
}): SuperadminAccess {
  const { user, session } = input;
  if (!user || !session || !user.emailVerified) return { ok: false };
  if (user.email.toLowerCase() !== SUPERADMIN_EMAIL) return { ok: false };
  if (input.googleConfigured) {
    // A password or GitHub session for the same email does not count. Google must vouch for the email.
    const google =
      session.loginMethod === "google" &&
      session.loginEmail === SUPERADMIN_EMAIL;
    return google ? { ok: true, devBypass: false } : { ok: false };
  }
  // Without Google keys, development lets the owner in after any sign-in. Production requires the keys.
  return input.appEnv === "development"
    ? { ok: true, devBypass: true }
    : { ok: false };
}
