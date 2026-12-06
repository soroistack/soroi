import { hmac } from "@noble/hashes/hmac.js";
import { sha1 } from "@noble/hashes/legacy.js";
import { sha256, sha512 } from "@noble/hashes/sha2.js";

// RFC 6238 codes from an otpauth:// URI or a bare base32 secret, as authenticator apps read them.

export type Totp = {
  secret: Uint8Array;
  digits: number;
  period: number;
  algorithm: "SHA1" | "SHA256" | "SHA512";
};

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function fromBase32(text: string) {
  const clean = text.toUpperCase().replace(/[\s=-]/g, "");
  const out: number[] = [];
  let bits = 0;
  let value = 0;
  for (const char of clean) {
    const digit = BASE32.indexOf(char);
    if (digit < 0) throw new Error("Not a base32 secret.");
    value = (value << 5) | digit;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out.push((value >> bits) & 255);
    }
  }
  return Uint8Array.from(out);
}

export function parseTotp(value: string): Totp | null {
  try {
    if (!value.startsWith("otpauth://")) {
      return {
        secret: fromBase32(value),
        digits: 6,
        period: 30,
        algorithm: "SHA1",
      };
    }
    const query = new Map(
      (value.split("?")[1] ?? "")
        .split("&")
        .map(
          (pair) => pair.split("=").map(decodeURIComponent) as [string, string],
        ),
    );
    const secret = query.get("secret");
    if (!secret) return null;
    const algorithm = (query.get("algorithm") ?? "SHA1").toUpperCase();
    return {
      secret: fromBase32(secret),
      digits: Number(query.get("digits") ?? 6) || 6,
      period: Number(query.get("period") ?? 30) || 30,
      algorithm:
        algorithm === "SHA256" || algorithm === "SHA512" ? algorithm : "SHA1",
    };
  } catch {
    return null;
  }
}

export function totpCode(totp: Totp, now = Date.now()) {
  const counter = Math.floor(now / 1000 / totp.period);
  const message = new Uint8Array(8);
  new DataView(message.buffer).setUint32(0, Math.floor(counter / 2 ** 32));
  new DataView(message.buffer).setUint32(4, counter >>> 0);
  const hash =
    totp.algorithm === "SHA512"
      ? sha512
      : totp.algorithm === "SHA256"
        ? sha256
        : sha1;
  const mac = hmac(hash, totp.secret, message);
  const offset = mac[mac.length - 1]! & 15;
  const binary =
    ((mac[offset]! & 127) << 24) |
    (mac[offset + 1]! << 16) |
    (mac[offset + 2]! << 8) |
    mac[offset + 3]!;
  return String(binary % 10 ** totp.digits).padStart(totp.digits, "0");
}

export const secondsLeft = (totp: Totp, now = Date.now()) =>
  totp.period - (Math.floor(now / 1000) % totp.period);
