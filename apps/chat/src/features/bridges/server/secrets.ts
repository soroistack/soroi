import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { env } from "~/platform/env";

// AES-256-GCM like the other secrets in Soroi, with a key of its own derived from AUTH_SECRET,
// the way @soroi/auth does it. A new AUTH_SECRET makes the stored keys unreadable: add the bots again.
const derive = (purpose: string) =>
  Buffer.from(
    hkdfSync("sha256", env.AUTH_SECRET, "", `soroi-chat:${purpose}`, 32),
  );
const sealKey = derive("bridge-secrets");
const signKey = derive("bridge-signatures");

/** Stored format: base64url of iv, tag and ciphertext. */
export function seal(value: object) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", sealKey, iv);
  const body = Buffer.concat([
    cipher.update(JSON.stringify(value), "utf8"),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

export function unseal<T>(sealed: string): T {
  const raw = Buffer.from(sealed, "base64url");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    sealKey,
    raw.subarray(0, 12),
  );
  decipher.setAuthTag(raw.subarray(12, 28));
  return JSON.parse(
    Buffer.concat([
      decipher.update(raw.subarray(28)),
      decipher.final(),
    ]).toString("utf8"),
  ) as T;
}

export function sign(data: string) {
  return createHmac("sha256", signKey).update(data).digest("base64url");
}

export function safeEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
