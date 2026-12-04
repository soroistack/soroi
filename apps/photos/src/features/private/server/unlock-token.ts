import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { Actor } from "~/features/media/server/service";

export const UNLOCK_COOKIE = "photos_private";
// The collection locks itself 10 minutes after it was opened, and when the person leaves the page.
export const UNLOCK_SECONDS = 10 * 60;

// A key of its own, so a token for the private collection is never valid anywhere else.
function key(secret: string) {
  return createHash("sha256").update(`soroi-photos-private:${secret}`).digest();
}

function signature(secret: string, payload: string) {
  return createHmac("sha256", key(secret)).update(payload).digest("base64url");
}

export function signUnlockToken(
  secret: string,
  actor: Actor,
  now = new Date(),
) {
  const expires = Math.floor(now.getTime() / 1000) + UNLOCK_SECONDS;
  const payload = `${actor.userId}.${actor.workspaceId}.${expires}`;
  return `${payload}.${signature(secret, payload)}`;
}

export function verifyUnlockToken(
  secret: string,
  token: string | undefined | null,
  actor: Actor,
  now = new Date(),
) {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 4) return false;
  const [userId, workspaceId, expires, given] = parts as [
    string,
    string,
    string,
    string,
  ];
  const expected = Buffer.from(
    signature(secret, `${userId}.${workspaceId}.${expires}`),
  );
  const actual = Buffer.from(given);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
    return false;
  return (
    userId === actor.userId &&
    workspaceId === actor.workspaceId &&
    Number(expires) > Math.floor(now.getTime() / 1000)
  );
}

// The media route runs outside TanStack Start, so it reads the cookie header itself.
export function unlockTokenFrom(request: Request) {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const [name, ...value] = part.trim().split("=");
    if (name === UNLOCK_COOKIE) return value.join("=");
  }
  return null;
}
