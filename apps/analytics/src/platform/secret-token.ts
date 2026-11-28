import { createHash, randomBytes } from "node:crypto";

export function newSecret(prefix: string) {
  return prefix + randomBytes(24).toString("base64url");
}

// Only hashes are stored, so a database leak exposes no working token.
export function hashSecret(secret: string) {
  return createHash("sha256").update(secret).digest("hex");
}
