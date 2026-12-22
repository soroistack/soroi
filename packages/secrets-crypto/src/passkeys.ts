// WebAuthn passkeys kept in login items (SPEC.md "Passkeys"). ES256 only: P-256 keys,
// SHA-256 and DER signatures. The desktop app signs with the Rust copy of this file.

import { p256 } from "@noble/curves/nist.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { hexToBytes, randomBytes } from "@noble/hashes/utils.js";
import { concat, fromB64url, toB64url, utf8 } from "./encoding";

export const ES256 = -7;

// The authenticator id that sites see. Fixed for every Soroi Secrets client.
export const PASSKEY_AAGUID = "a3c0bed8-ea11-4e0b-9b34-96abd881a531";

export const passkeyFlags = {
  userPresent: 0x01,
  userVerified: 0x04,
  backupEligible: 0x08,
  backedUp: 0x10,
  attested: 0x40,
};

// Synced passkeys say "backed up", and Secrets checks the person before every use.
export const ASSERT_FLAGS = 0x01 | 0x04 | 0x08 | 0x10;
export const CREATE_FLAGS = ASSERT_FLAGS | passkeyFlags.attested;

export interface Passkey {
  credentialId: string;
  rpId: string;
  rpName?: string;
  userHandle: string;
  userName: string;
  userDisplayName?: string;
  privateKey: string;
  algorithm: number;
  // Stays 0. A counter that each device moves on its own would break sign-ins after a sync.
  signCount: number;
  createdAt: string;
  [extra: string]: unknown;
}

// PKCS#8 as WebCrypto exports a P-256 key: the scalar, then the public point.
const PKCS8_HEAD = hexToBytes(
  "308187020100301306072a8648ce3d020106082a8648ce3d030107046d306b0201010420",
);
const PKCS8_MID = hexToBytes("a144034200");
// The same without the public point. Read, never written.
const PKCS8_SHORT_HEAD = hexToBytes(
  "3041020100301306072a8648ce3d020106082a8648ce3d030107042730250201010420",
);
const SPKI_HEAD = hexToBytes(
  "3059301306072a8648ce3d020106082a8648ce3d030107034200",
);

const startsWith = (bytes: Uint8Array, head: Uint8Array) =>
  bytes.length >= head.length && head.every((b, i) => bytes[i] === b);

export function pkcs8FromScalar(scalar: Uint8Array) {
  return concat(PKCS8_HEAD, scalar, PKCS8_MID, p256.getPublicKey(scalar, false));
}

export function scalarFromPkcs8(pkcs8: Uint8Array) {
  const long = pkcs8.length === PKCS8_HEAD.length + 32 + PKCS8_MID.length + 65;
  if (long && startsWith(pkcs8, PKCS8_HEAD)) {
    return pkcs8.slice(PKCS8_HEAD.length, PKCS8_HEAD.length + 32);
  }
  if (
    pkcs8.length === PKCS8_SHORT_HEAD.length + 32 &&
    startsWith(pkcs8, PKCS8_SHORT_HEAD)
  ) {
    return pkcs8.slice(PKCS8_SHORT_HEAD.length);
  }
  throw new Error("Not a P-256 PKCS#8 key.");
}

export function newPasskey(
  input: {
    rpId: string;
    rpName?: string;
    userHandle: Uint8Array;
    userName: string;
    userDisplayName?: string;
  },
  scalar: Uint8Array = p256.utils.randomSecretKey(),
  credentialId: Uint8Array = randomBytes(16),
  createdAt = new Date().toISOString(),
): Passkey {
  return {
    credentialId: toB64url(credentialId),
    rpId: input.rpId,
    ...(input.rpName ? { rpName: input.rpName } : {}),
    userHandle: toB64url(input.userHandle),
    userName: input.userName,
    ...(input.userDisplayName
      ? { userDisplayName: input.userDisplayName }
      : {}),
    privateKey: toB64url(pkcs8FromScalar(scalar)),
    algorithm: ES256,
    signCount: 0,
    createdAt,
  };
}

const scalarOf = (passkey: Passkey) =>
  scalarFromPkcs8(fromB64url(passkey.privateKey));

// The uncompressed point: 0x04, x, y.
export const passkeyPublicKey = (passkey: Passkey) =>
  p256.getPublicKey(scalarOf(passkey), false);

export const passkeySpki = (publicKey: Uint8Array) =>
  concat(SPKI_HEAD, publicKey);

// COSE_Key {1: 2 (EC2), 3: -7 (ES256), -1: 1 (P-256), -2: x, -3: y} in canonical CBOR.
export function coseKey(publicKey: Uint8Array) {
  return concat(
    hexToBytes("a5010203262001215820"),
    publicKey.subarray(1, 33),
    hexToBytes("225820"),
    publicKey.subarray(33, 65),
  );
}

function uint32(n: number) {
  const out = new Uint8Array(4);
  new DataView(out.buffer).setUint32(0, n);
  return out;
}

const aaguidBytes = () => hexToBytes(PASSKEY_AAGUID.replace(/-/g, ""));

export function authenticatorData(input: {
  rpId: string;
  flags: number;
  signCount: number;
  credential?: { id: Uint8Array; publicKey: Uint8Array };
}) {
  const head = concat(
    sha256(utf8(input.rpId)),
    Uint8Array.of(input.flags),
    uint32(input.signCount),
  );
  if (!input.credential) return head;
  const { id, publicKey } = input.credential;
  return concat(
    head,
    aaguidBytes(),
    Uint8Array.of(id.length >> 8, id.length & 0xff),
    id,
    coseKey(publicKey),
  );
}

function cborBytesHead(length: number) {
  if (length < 24) return Uint8Array.of(0x40 + length);
  if (length < 256) return Uint8Array.of(0x58, length);
  return Uint8Array.of(0x59, length >> 8, length & 0xff);
}

// {"fmt": "none", "attStmt": {}, "authData": authData} in canonical CBOR key order.
export function attestationObject(authData: Uint8Array) {
  return concat(
    hexToBytes("a363666d74646e6f6e656761747453746d74a0686175746844617461"),
    cborBytesHead(authData.length),
    authData,
  );
}

export const passkeyAuthData = (passkey: Passkey, flags = ASSERT_FLAGS) =>
  authenticatorData({
    rpId: passkey.rpId,
    flags,
    signCount: passkey.signCount,
  });

export const passkeyCreateAuthData = (passkey: Passkey) =>
  authenticatorData({
    rpId: passkey.rpId,
    flags: CREATE_FLAGS,
    signCount: passkey.signCount,
    credential: {
      id: fromB64url(passkey.credentialId),
      publicKey: passkeyPublicKey(passkey),
    },
  });

// RFC 6979 nonce and low S, so the Rust signer gives the same bytes.
export function signAssertion(
  passkey: Passkey,
  authData: Uint8Array,
  clientDataHash: Uint8Array,
) {
  return p256.sign(concat(authData, clientDataHash), scalarOf(passkey), {
    format: "der",
    lowS: true,
  });
}

export const passkeysOf = (data: { passkeys?: unknown }) =>
  Array.isArray(data.passkeys) ? (data.passkeys as Passkey[]) : [];
