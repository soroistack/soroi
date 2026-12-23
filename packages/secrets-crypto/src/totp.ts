import { hmac } from "@noble/hashes/hmac.js";
import { sha1 } from "@noble/hashes/legacy.js";
import { sha256, sha512 } from "@noble/hashes/sha2.js";

// One-time codes (RFC 6238). The `totp` field holds an `otpauth://totp/...` link or a bare
// base32 key. The desktop app reads the same values (`soroi-secrets/src/totp.rs`).

export type OtpAlgorithm = "SHA1" | "SHA256" | "SHA512";

export interface OtpParams {
  secret: Uint8Array;
  algorithm: OtpAlgorithm;
  digits: number;
  period: number;
  issuer: string;
  account: string;
}

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function fromBase32(text: string) {
  const clean = text.replace(/[\s=-]/g, "").toUpperCase();
  const out: number[] = [];
  let value = 0;
  let bits = 0;
  for (const char of clean) {
    const digit = BASE32.indexOf(char);
    if (digit < 0) return null;
    value = ((value << 5) | digit) & 0xffff;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out.push((value >> bits) & 0xff);
    }
  }
  return out.length > 0 ? Uint8Array.from(out) : null;
}

export function toBase32(bytes: Uint8Array) {
  let out = "";
  let value = 0;
  let bits = 0;
  for (const byte of bytes) {
    value = ((value << 8) | byte) & 0xffff;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out += BASE32[(value >> bits) & 31];
    }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
  return out;
}

function decode(text: string) {
  try {
    return decodeURIComponent(text.replace(/\+/g, " "));
  } catch {
    return text;
  }
}

export function parseOtp(value: string): OtpParams | null {
  const text = value.trim();
  const params: OtpParams = {
    secret: new Uint8Array(),
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    issuer: "",
    account: "",
  };
  const link = /^otpauth:\/\/([^/?#]+)\/([^?#]*)\?([^#]*)/i.exec(text);
  if (!link) {
    const secret = fromBase32(text);
    return secret ? { ...params, secret } : null;
  }
  if (link[1]!.toLowerCase() !== "totp") return null;
  const label = decode(link[2]!);
  const colon = label.indexOf(":");
  params.account = (colon >= 0 ? label.slice(colon + 1) : label).trim();
  if (colon >= 0) params.issuer = label.slice(0, colon).trim();
  for (const pair of link[3]!.split("&")) {
    const at = pair.indexOf("=");
    const key = (at >= 0 ? pair.slice(0, at) : pair).toLowerCase();
    const raw = decode(at >= 0 ? pair.slice(at + 1) : "");
    if (key === "secret") {
      const secret = fromBase32(raw);
      if (!secret) return null;
      params.secret = secret;
    } else if (key === "issuer" && raw) {
      params.issuer = raw.trim();
    } else if (key === "algorithm") {
      // Some apps write "SHA-256" or "HmacSHA256". An unknown name fails: SHA1 would show wrong codes.
      const name = raw.toUpperCase().replace(/^HMAC|-/g, "") || "SHA1";
      if (name !== "SHA1" && name !== "SHA256" && name !== "SHA512") return null;
      params.algorithm = name;
    } else if (key === "digits") {
      const digits = Number(raw);
      if (!Number.isInteger(digits) || digits < 6 || digits > 10) return null;
      params.digits = digits;
    } else if (key === "period") {
      const period = Number(raw);
      if (!Number.isInteger(period) || period <= 0) return null;
      params.period = period;
    }
  }
  return params.secret.length > 0 ? params : null;
}

const HASHES = { SHA1: sha1, SHA256: sha256, SHA512: sha512 };

export function otpCodeAt(params: OtpParams, unixSeconds: number) {
  const counter = new Uint8Array(8);
  let step = Math.floor(unixSeconds / params.period);
  for (let i = 7; i >= 0; i--) {
    counter[i] = step & 0xff;
    step = Math.floor(step / 256);
  }
  const mac = hmac(HASHES[params.algorithm], params.secret, counter);
  const offset = mac[mac.length - 1]! & 0x0f;
  const bin =
    ((mac[offset]! & 0x7f) << 24) |
    (mac[offset + 1]! << 16) |
    (mac[offset + 2]! << 8) |
    mac[offset + 3]!;
  const code = bin % 10 ** params.digits;
  return String(code).padStart(params.digits, "0");
}

/** The code now and the seconds it stays valid. Null when the value is not a TOTP key. */
export function currentOtp(value: string, nowMs = Date.now()) {
  const params = parseOtp(value);
  if (!params) return null;
  const seconds = Math.floor(nowMs / 1000);
  return {
    code: otpCodeAt(params, seconds),
    left: params.period - (seconds % params.period),
    period: params.period,
  };
}

export function otpLink(params: OtpParams) {
  const label = params.issuer
    ? `${params.issuer}:${params.account}`
    : params.account;
  const query = new URLSearchParams({ secret: toBase32(params.secret) });
  if (params.issuer) query.set("issuer", params.issuer);
  if (params.algorithm !== "SHA1") query.set("algorithm", params.algorithm);
  if (params.digits !== 6) query.set("digits", String(params.digits));
  if (params.period !== 30) query.set("period", String(params.period));
  return `otpauth://totp/${encodeURIComponent(label)}?${query}`;
}

/**
 * Turns a pasted key or link into the value to store: an `otpauth://` link.
 * A bare key gets the item name as its issuer. Null when the text is no TOTP key.
 */
export function normalizeOtp(input: string, fallback: { issuer?: string; account?: string } = {}) {
  const params = parseOtp(input);
  if (!params) return null;
  return otpLink({
    ...params,
    issuer: params.issuer || fallback.issuer?.trim() || "",
    account: params.account || fallback.account?.trim() || "",
  });
}
