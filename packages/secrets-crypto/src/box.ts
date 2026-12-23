import { xchacha20poly1305 } from "@noble/ciphers/chacha.js";
import { x25519 } from "@noble/curves/ed25519.js";
import { hkdf } from "@noble/hashes/hkdf.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { randomBytes } from "@noble/hashes/utils.js";
import { concat, fromB64url, toB64url, utf8 } from "./encoding";
import type { Keypair } from "./types";

const SYM = "x1.";
const SEALED = "s1.";
const NONCE = 24;
const KEY = 32;

export type Plaintext = Uint8Array | string;

const bytes = (input: Plaintext) =>
  typeof input === "string" ? utf8(input) : input;

export function newKey() {
  return randomBytes(KEY);
}

export function newKeypair(
  privateKey = x25519.utils.randomSecretKey(),
): Keypair {
  return { privateKey, publicKey: x25519.getPublicKey(privateKey) };
}

export function sealSym(
  key: Uint8Array,
  plaintext: Plaintext,
  context: string,
  nonce: Uint8Array = randomBytes(NONCE),
) {
  const ct = xchacha20poly1305(key, nonce, utf8(context)).encrypt(
    bytes(plaintext),
  );
  return SYM + toB64url(concat(nonce, ct));
}

export function openSym(key: Uint8Array, boxed: string, context: string) {
  if (!boxed.startsWith(SYM)) throw new Error("Not a symmetric box.");
  const raw = fromB64url(boxed.slice(SYM.length));
  return xchacha20poly1305(key, raw.subarray(0, NONCE), utf8(context)).decrypt(
    raw.subarray(NONCE),
  );
}

function sealKey(shared: Uint8Array, ephPublic: Uint8Array, to: Uint8Array) {
  return hkdf(
    sha256,
    shared,
    concat(ephPublic, to),
    utf8("soroi-secrets/v1/seal"),
    KEY,
  );
}

export function sealTo(
  recipientPublic: Uint8Array,
  plaintext: Plaintext,
  context: string,
  ephemeral = newKeypair(),
  nonce: Uint8Array = randomBytes(NONCE),
) {
  const key = sealKey(
    x25519.getSharedSecret(ephemeral.privateKey, recipientPublic),
    ephemeral.publicKey,
    recipientPublic,
  );
  const ct = xchacha20poly1305(key, nonce, utf8(context)).encrypt(
    bytes(plaintext),
  );
  return SEALED + toB64url(concat(ephemeral.publicKey, nonce, ct));
}

export function openSealed(
  recipient: Keypair,
  boxed: string,
  context: string,
) {
  if (!boxed.startsWith(SEALED)) throw new Error("Not a sealed box.");
  const raw = fromB64url(boxed.slice(SEALED.length));
  const ephPublic = raw.subarray(0, KEY);
  const key = sealKey(
    x25519.getSharedSecret(recipient.privateKey, ephPublic),
    ephPublic,
    recipient.publicKey,
  );
  return xchacha20poly1305(
    key,
    raw.subarray(KEY, KEY + NONCE),
    utf8(context),
  ).decrypt(raw.subarray(KEY + NONCE));
}

export const isSealed = (boxed: string) => boxed.startsWith(SEALED);
