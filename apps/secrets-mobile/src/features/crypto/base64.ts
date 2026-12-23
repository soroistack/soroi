import { fromB64url, toB64url } from "@soroi/secrets-crypto";

// Native code takes standard base64 with padding. The spec format is base64url without padding.

export function toBase64(bytes: Uint8Array) {
  const url = toB64url(bytes).replace(/-/g, "+").replace(/_/g, "/");
  return url + "=".repeat((4 - (url.length % 4)) % 4);
}

export function fromBase64(text: string) {
  return fromB64url(
    text.replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_"),
  );
}
