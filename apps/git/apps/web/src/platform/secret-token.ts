import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const alphabet = "abcdefghijklmnopqrstuvwxyz234567";

// 20 random bytes in lower-case base32, the same shape as the Go server's tokens.
export function newSecret(prefix: string) {
  const bytes = randomBytes(20);
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  return prefix + out;
}

// Only hashes are stored, so a database leak exposes no working token.
export function hashSecret(secret: string) {
  return createHash("sha256").update(secret).digest("hex");
}

export function sameSecret(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
