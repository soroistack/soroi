import { createHash } from "node:crypto";

export function utcDay(at: Date) {
  return at.toISOString().slice(0, 10);
}

// The same person on the same site on the same day gets the same id. Nothing else links them.
export function visitorId(
  salt: string,
  siteId: string,
  ip: string,
  userAgent: string,
) {
  return createHash("sha256")
    .update(`${salt}|${siteId}|${ip}|${userAgent}`)
    .digest("base64url")
    .slice(0, 22);
}
