import type { Keypair } from "@soroi/secrets-crypto";
import { randomBytes } from "@noble/hashes/utils.js";
import {
  contexts,
  fromB64url,
  fromUtf8,
  openSealed,
  sealTo,
  toB64url,
} from "@soroi/secrets-crypto";

// SPEC.md "Adding a device by QR". The new device shows the code, a trusted device scans it
// and seals the secret key to the new device's one-time public key.

export type PairOffer = {
  deviceId: string;
  publicKey: Uint8Array;
  code: string;
};

export function newCode() {
  const bytes = randomBytes(4);
  const n = new DataView(bytes.buffer).getUint32(0) % 1_000_000;
  return String(n).padStart(6, "0");
}

export const pairUrl = (offer: PairOffer) =>
  `soroi-secrets://pair?d=${encodeURIComponent(offer.deviceId)}&k=${toB64url(offer.publicKey)}&c=${offer.code}`;

export function parsePairUrl(text: string): PairOffer | null {
  const match = /^soroi-secrets:\/\/pair\?(.+)$/.exec(text.trim());
  if (!match) return null;
  const query = new Map(
    match[1]!
      .split("&")
      .map(
        (pair) => pair.split("=").map(decodeURIComponent) as [string, string],
      ),
  );
  const deviceId = query.get("d");
  const key = query.get("k");
  const code = query.get("c");
  if (!deviceId || !key || !code || !/^\d{6}$/.test(code)) return null;
  try {
    const publicKey = fromB64url(key);
    if (publicKey.length !== 32) return null;
    return { deviceId, publicKey, code };
  } catch {
    return null;
  }
}

// SPEC.md says json({secretKey}) without an encoding. Bytes travel as base64url everywhere else, so this does too.
export const sealPairBox = (offer: PairOffer, secretKey: Uint8Array) =>
  sealTo(
    offer.publicKey,
    JSON.stringify({ secretKey: toB64url(secretKey) }),
    contexts.pair(offer.deviceId),
  );

export function openPairBox(me: Keypair, deviceId: string, box: string) {
  const json = JSON.parse(
    fromUtf8(openSealed(me, box, contexts.pair(deviceId))),
  ) as { secretKey?: string };
  if (!json.secretKey) throw new Error("The other device sent no secret key.");
  const key = fromB64url(json.secretKey);
  if (key.length !== 16) throw new Error("The other device sent a broken key.");
  return key;
}
