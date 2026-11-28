// How a session signed in. better-auth calls sessionLoginFields() from the session create hook,
// so the values come from the server-side endpoint and never from client input.

export interface AuthEndpointContext {
  path?: string;
  params?: Record<string, string | undefined>;
}

export interface GoogleAccountToken {
  accountId: string;
  idToken: string | null;
}

export interface LoginFields {
  loginMethod: string | null;
  loginEmail: string | null;
}

const GOOGLE_ISSUERS = new Set([
  "accounts.google.com",
  "https://accounts.google.com",
]);

export function loginMethodOf(context: AuthEndpointContext | null) {
  switch (context?.path) {
    // The OAuth redirect callback, e.g. /api/auth/callback/google.
    case "/callback/:id":
      return context.params?.id ?? null;
    case "/sign-in/email":
    case "/sign-up/email":
    case "/verify-email":
      return "email";
    default:
      return null;
  }
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const [, payload] = token.split(".");
  if (!payload) return null;
  try {
    const json = Buffer.from(payload, "base64url").toString("utf8");
    const value: unknown = JSON.parse(json);
    return value && typeof value === "object"
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

// The verified email of a Google ID token, lower case. Null unless Google issued it for Dokkr's client
// and for this account. The token came from Google's token endpoint over TLS during this sign-in.
export function googleVerifiedEmail(
  account: GoogleAccountToken,
  clientId: string,
) {
  if (!account.idToken || !clientId) return null;
  const claims = decodeJwtPayload(account.idToken);
  if (!claims) return null;
  const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (
    !GOOGLE_ISSUERS.has(String(claims.iss)) ||
    !audience.includes(clientId) ||
    claims.sub !== account.accountId ||
    claims.email_verified !== true ||
    typeof claims.email !== "string"
  ) {
    return null;
  }
  return claims.email.toLowerCase();
}

// Every new session gets both fields, so a stale value can never carry over.
export async function sessionLoginFields(
  userId: string,
  context: AuthEndpointContext | null,
  deps: {
    googleClientId: string;
    // The user's Google account that this sign-in just wrote, newest first.
    latestGoogleAccount: (userId: string) => Promise<GoogleAccountToken | null>;
  },
): Promise<LoginFields> {
  const loginMethod = loginMethodOf(context);
  if (loginMethod !== "google") return { loginMethod, loginEmail: null };
  const account = await deps.latestGoogleAccount(userId);
  return {
    loginMethod,
    loginEmail: account
      ? googleVerifiedEmail(account, deps.googleClientId)
      : null,
  };
}
