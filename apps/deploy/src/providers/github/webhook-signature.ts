import { createHmac, timingSafeEqual } from "node:crypto";

// Checks X-Hub-Signature-256 ("sha256=<hex>") over the raw body. Constant-time.
export function verifyGithubSignature(input: {
  rawBody: string;
  signature: string | null;
  secret: string;
}) {
  if (!input.secret || !input.signature?.startsWith("sha256=")) return false;
  const received = Buffer.from(input.signature.slice("sha256=".length), "hex");
  const expected = createHmac("sha256", input.secret)
    .update(input.rawBody, "utf8")
    .digest();
  return (
    received.length === expected.length && timingSafeEqual(received, expected)
  );
}

export function signGithubPayload(rawBody: string, secret: string) {
  return `sha256=${createHmac("sha256", secret).update(rawBody, "utf8").digest("hex")}`;
}
