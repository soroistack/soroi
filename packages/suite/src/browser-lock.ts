// Ties a login to one browser in Account and Deploy. Every Soroi app receives the shared session cookie
// and holds AUTH_SECRET, so a broken app could act as the person in both. Account and Deploy therefore also
// ask for a cookie of their own host, which no other app receives. It is signed with DEPLOY_RELAY_SECRET,
// which only those two hold. Import it only in server code.
import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";

export type LockPurpose = "account-browser" | "deploy-browser" | "deploy-known-browser" | "deploy-ticket";

export const LOCK_COOKIE_SECONDS = 400 * 86_400;
const TICKET_SECONDS = 60;

/** What the browser cookie holds: a signature over the session token (or the user id). */
export function lockProof(secret: string, purpose: LockPurpose, value: string) {
  const key = Buffer.from(hkdfSync("sha256", secret, "", `soroi-browser-lock:${purpose}`, 32));
  return createHmac("sha256", key).update(value).digest("base64url");
}

export function isLockProof(secret: string, purpose: LockPurpose, value: string, proof: string | null) {
  const expected = Buffer.from(lockProof(secret, purpose, value));
  const given = Buffer.from(proof ?? "");
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** Account's word to Deploy that this browser signed in. `state` ties it to the browser that asked. */
export function signDeployTicket(secret: string, input: { state: string; sessionToken: string }, now = new Date()) {
  const expires = Math.floor(now.getTime() / 1000) + TICKET_SECONDS;
  return `${expires}.${lockProof(secret, "deploy-ticket", `${expires}.${input.state}.${input.sessionToken}`)}`;
}

export function isDeployTicket(
  secret: string,
  ticket: string,
  input: { state: string; sessionToken: string },
  now = new Date(),
) {
  const [expires = "", proof = ""] = ticket.split(".");
  return (
    Number(expires) * 1000 > now.getTime() &&
    isLockProof(secret, "deploy-ticket", `${expires}.${input.state}.${input.sessionToken}`, proof)
  );
}

/** `@soroi/auth` names the shared session cookie this way. */
export function sessionCookieName(baseUrl: string) {
  return `${isHttps(baseUrl) ? "__Secure-" : ""}soroi_session`;
}

/** A browser sends a `__Host-` cookie only to the host that set it, and no other host can overwrite it. */
export function hostCookieName(baseUrl: string, name: string) {
  return `${isHttps(baseUrl) ? "__Host-" : ""}${name}`;
}

export function isHttps(baseUrl: string) {
  return baseUrl.startsWith("https://");
}

export function readCookie(header: string | null, name: string) {
  for (const part of (header ?? "").split(";")) {
    const index = part.indexOf("=");
    if (index > 0 && part.slice(0, index).trim() === name) return part.slice(index + 1).trim();
  }
  return null;
}
