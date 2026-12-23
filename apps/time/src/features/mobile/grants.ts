import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export type Grant = {
  token: string;
  email: string;
  workspace: string;
  workspaceId: string;
};

type Pending = Grant & { challenge: string; expiresAt: number };

const TTL_MS = 2 * 60 * 1000;

// Pending grants live in memory only, so a token never sits in the database unhashed.
// A server restart in the 2 minutes between Connect and the exchange makes the phone start over.
const pending = new Map<string, Pending>();

function hash(value: string) {
  return createHash("sha256").update(value).digest("base64url");
}

/** The PKCE S256 challenge of a verifier. */
export function challengeOf(verifier: string) {
  return hash(verifier);
}

function prune(now: number) {
  for (const [key, grant] of pending) {
    if (grant.expiresAt <= now) pending.delete(key);
  }
}

/** Keeps a grant for one exchange and returns its one-time code. */
export function putGrant(grant: Grant, challenge: string, now = Date.now()) {
  prune(now);
  const code = randomBytes(32).toString("base64url");
  pending.set(hash(code), { ...grant, challenge, expiresAt: now + TTL_MS });
  return code;
}

/**
 * Gives the grant for a code once. The verifier must match the challenge from putGrant,
 * so an app that catches the redirect cannot use the code.
 */
export function takeGrant(
  code: string,
  verifier: string,
  now = Date.now(),
): Grant | null {
  const key = hash(code);
  const found = pending.get(key);
  if (!found) return null;
  pending.delete(key);
  if (found.expiresAt <= now) return null;
  const expected = Buffer.from(found.challenge);
  const actual = Buffer.from(challengeOf(verifier));
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return null;
  }
  return {
    token: found.token,
    email: found.email,
    workspace: found.workspace,
    workspaceId: found.workspaceId,
  };
}
