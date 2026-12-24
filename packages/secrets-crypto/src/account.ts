import { ed25519 } from "@noble/curves/ed25519.js";
import { argon2idAsync } from "@noble/hashes/argon2.js";
import { hkdf } from "@noble/hashes/hkdf.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { randomBytes } from "@noble/hashes/utils.js";
import { kemPublicOf, newKeypair, openSym, sealSym } from "./box";
import {
  concat,
  fromB64url,
  fromCrockford,
  fromUtf8,
  toB64url,
  toCrockford,
  utf8,
} from "./encoding";
import type { Keypair, Recipient } from "./types";

export const KDF_PARAMS = { m: 65536, t: 3, p: 1, dkLen: 32 } as const;

const info = (name: string) => utf8(`soroi-secrets/v1/${name}`);

export function kdf(
  masterPassword: string,
  salt: Uint8Array,
  onProgress?: (done: number) => void,
) {
  return argon2idAsync(utf8(masterPassword.normalize("NFKC")), salt, {
    ...KDF_PARAMS,
    onProgress,
  });
}

export function deriveAuk(
  k1: Uint8Array,
  secretKey: Uint8Array,
  accountId: string,
) {
  const salt = utf8(accountId.toLowerCase());
  const k2 = hkdf(sha256, secretKey, salt, info("secret-key"), 32);
  return hkdf(sha256, concat(k1, k2), salt, info("auk"), 32);
}

export function deriveRecoveryKey(recoveryCode: Uint8Array, accountId: string) {
  return hkdf(
    sha256,
    recoveryCode,
    utf8(accountId.toLowerCase()),
    info("recovery"),
    32,
  );
}

export async function unlockKey(input: {
  masterPassword: string;
  secretKey: Uint8Array;
  salt: Uint8Array;
  accountId: string;
  onProgress?: (done: number) => void;
}) {
  const k1 = await kdf(input.masterPassword, input.salt, input.onProgress);
  return deriveAuk(k1, input.secretKey, input.accountId);
}

export type KeyText = "A1" | "R1";

// 16 bytes as "A1-" + 26 Crockford characters in groups of 6.
export function formatKeyText(prefix: KeyText, key: Uint8Array) {
  const groups = toCrockford(key).match(/.{1,6}/g) ?? [];
  return [prefix, ...groups].join("-");
}

export function parseKeyText(prefix: KeyText, text: string) {
  const clean = text.replace(/[\s-]/g, "").toUpperCase();
  if (!clean.startsWith(prefix)) throw new Error(`Expected a ${prefix} key.`);
  const key = fromCrockford(clean.slice(prefix.length));
  if (key.length !== 16) throw new Error("Wrong key length.");
  return key;
}

export interface AccountKeys {
  encPrivate: Uint8Array;
  encPublic: Uint8Array;
  sigPrivate: Uint8Array;
  sigPublic: Uint8Array;
}

export function newAccountKeys(): AccountKeys {
  const enc = newKeypair();
  const sigPrivate = ed25519.utils.randomSecretKey();
  return {
    encPrivate: enc.privateKey,
    encPublic: enc.publicKey,
    sigPrivate,
    sigPublic: ed25519.getPublicKey(sigPrivate),
  };
}

const keysetJson = (keys: AccountKeys) =>
  JSON.stringify({
    encPrivate: toB64url(keys.encPrivate),
    sigPrivate: toB64url(keys.sigPrivate),
  });

function keysFromJson(json: Uint8Array): AccountKeys {
  const parsed = JSON.parse(fromUtf8(json)) as {
    encPrivate: string;
    sigPrivate: string;
  };
  const enc = newKeypair(fromB64url(parsed.encPrivate));
  const sigPrivate = fromB64url(parsed.sigPrivate);
  return {
    encPrivate: enc.privateKey,
    encPublic: enc.publicKey,
    sigPrivate,
    sigPublic: ed25519.getPublicKey(sigPrivate),
  };
}

export const keysetContext = (accountId: string) => `keyset:${accountId}`;
export const recoveryKeysetContext = (accountId: string) =>
  `recovery-keyset:${accountId}`;

export const sealKeyset = (
  auk: Uint8Array,
  keys: AccountKeys,
  accountId: string,
  nonce?: Uint8Array,
) => sealSym(auk, keysetJson(keys), keysetContext(accountId), nonce);

export const openKeyset = (auk: Uint8Array, keyset: string, accountId: string) =>
  keysFromJson(openSym(auk, keyset, keysetContext(accountId)));

export const sealRecoveryKeyset = (
  rk: Uint8Array,
  keys: AccountKeys,
  accountId: string,
  nonce?: Uint8Array,
) => sealSym(rk, keysetJson(keys), recoveryKeysetContext(accountId), nonce);

export const openRecoveryKeyset = (
  rk: Uint8Array,
  keyset: string,
  accountId: string,
) => keysFromJson(openSym(rk, keyset, recoveryKeysetContext(accountId)));

const bundleMessage = (accountId: string, encPublic: Uint8Array) =>
  utf8(`soroi-secrets/v1/key-bundle:${accountId}:${toB64url(encPublic)}`);

export const signKeyBundle = (keys: AccountKeys, accountId: string) =>
  toB64url(
    ed25519.sign(bundleMessage(accountId, keys.encPublic), keys.sigPrivate),
  );

export const verifyKeyBundle = (
  bundle: { encPublic: Uint8Array; sigPublic: Uint8Array; signature: string },
  accountId: string,
) =>
  ed25519.verify(
    fromB64url(bundle.signature),
    bundleMessage(accountId, bundle.encPublic),
    bundle.sigPublic,
  );

// The ML-KEM key comes from the signing seed, so every device and the recovery kit already have it.
// A quantum computer gets the signing scalar from sigPublic, not the seed it was hashed from.
export const accountKemSeed = (keys: AccountKeys) =>
  hkdf(
    sha256,
    keys.sigPrivate,
    undefined,
    utf8("soroi-secrets/v2/account-kem"),
    64,
  );

export const accountKeypair = (keys: AccountKeys): Keypair => ({
  privateKey: keys.encPrivate,
  publicKey: keys.encPublic,
  kemSeed: accountKemSeed(keys),
});

export const accountRecipient = (keys: AccountKeys) => ({
  publicKey: keys.encPublic,
  kemPublic: kemPublicOf(accountKemSeed(keys)),
});

const kemBundleMessage = (
  accountId: string,
  encPublic: Uint8Array,
  kemPublic: Uint8Array,
) =>
  utf8(
    `soroi-secrets/v2/key-bundle:${accountId}:${toB64url(encPublic)}:${toB64url(kemPublic)}`,
  );

export const signKemBundle = (keys: AccountKeys, accountId: string) => {
  const { publicKey, kemPublic } = accountRecipient(keys);
  return toB64url(
    ed25519.sign(
      kemBundleMessage(accountId, publicKey, kemPublic),
      keys.sigPrivate,
    ),
  );
};

export interface PublishedKeys {
  encPublic: string;
  sigPublic: string;
  keyBundleSig: string;
  kemPublic: string | null;
  kemSig: string | null;
}

// Null: the person did not sign these keys. Never seal a vault key to them.
export function verifiedRecipient(
  row: PublishedKeys,
  accountId: string,
): Recipient | null {
  const encPublic = fromB64url(row.encPublic);
  const sigPublic = fromB64url(row.sigPublic);
  const bundle = { encPublic, sigPublic, signature: row.keyBundleSig };
  if (!verifyKeyBundle(bundle, accountId)) return null;
  if (!row.kemPublic || !row.kemSig) return { publicKey: encPublic };
  const kemPublic = fromB64url(row.kemPublic);
  const signed = ed25519.verify(
    fromB64url(row.kemSig),
    kemBundleMessage(accountId, encPublic, kemPublic),
    sigPublic,
  );
  return signed ? { publicKey: encPublic, kemPublic } : null;
}

export const fingerprint = (sigPublic: Uint8Array) =>
  toCrockford(sha256(sigPublic).subarray(0, 8));

export const newSalt = () => randomBytes(16);
export const newSecretKey = () => randomBytes(16);
