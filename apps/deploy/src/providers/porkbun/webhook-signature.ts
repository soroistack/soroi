import { createHmac, timingSafeEqual } from "node:crypto";

// Porkbun signs "{timestamp}.{rawBody}" with HMAC-SHA256 and sends "sha256=<hex>".
// Deliveries older than 5 minutes are refused, so a captured request cannot be replayed later.
export const PORKBUN_SIGNATURE_MAX_AGE_SECONDS = 300;

export function signPorkbunPayload(input: {
  rawBody: string;
  timestamp: string;
  secret: string;
}) {
  return `sha256=${createHmac("sha256", input.secret)
    .update(`${input.timestamp}.${input.rawBody}`, "utf8")
    .digest("hex")}`;
}

export function verifyPorkbunSignature(input: {
  rawBody: string;
  signature: string | null;
  timestamp: string | null;
  secret: string;
  nowMs: number;
}) {
  const { signature, timestamp, secret } = input;
  if (!secret || !signature?.startsWith("sha256=") || !timestamp) return false;
  if (!/^\d{1,12}$/.test(timestamp)) return false;
  const age = Math.abs(input.nowMs / 1000 - Number(timestamp));
  if (age > PORKBUN_SIGNATURE_MAX_AGE_SECONDS) return false;
  const expected = Buffer.from(
    signPorkbunPayload({ rawBody: input.rawBody, timestamp, secret }),
  );
  const received = Buffer.from(signature);
  return (
    received.length === expected.length && timingSafeEqual(received, expected)
  );
}
