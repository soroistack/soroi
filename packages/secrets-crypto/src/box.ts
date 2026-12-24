import { xchacha20poly1305 } from "@noble/ciphers/chacha.js";
import { x25519 } from "@noble/curves/ed25519.js";
import { hkdf } from "@noble/hashes/hkdf.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { randomBytes } from "@noble/hashes/utils.js";
import { ml_kem768 } from "@noble/post-quantum/ml-kem.js";
import { concat, fromB64url, toB64url, utf8 } from "./encoding";
import type { Keypair, Recipient } from "./types";

const SYM = "x1.";
const SEALED = "s1.";
const HYBRID = "s2.";
const NONCE = 24;
const KEY = 32;
const KEM_CT = 1088;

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

export const kemPublicOf = (kemSeed: Uint8Array) =>
  ml_kem768.keygen(kemSeed).publicKey;

// Both secrets go into the key, so an attacker has to break X25519 and ML-KEM.
function hybridKey(
  dh: Uint8Array,
  kemShared: Uint8Array,
  publicParts: Uint8Array[],
) {
  return hkdf(
    sha256,
    concat(dh, kemShared),
    sha256(concat(...publicParts)),
    utf8("soroi-secrets/v2/seal"),
    KEY,
  );
}

function sealHybrid(
  recipientPublic: Uint8Array,
  kemPublic: Uint8Array,
  plaintext: Plaintext,
  context: string,
  ephemeral: Keypair,
  nonce: Uint8Array,
  kemRandom: Uint8Array,
) {
  const kem = ml_kem768.encapsulate(kemPublic, kemRandom);
  const key = hybridKey(
    x25519.getSharedSecret(ephemeral.privateKey, recipientPublic),
    kem.sharedSecret,
    [ephemeral.publicKey, recipientPublic, kem.cipherText, kemPublic],
  );
  const ct = xchacha20poly1305(key, nonce, utf8(context)).encrypt(
    bytes(plaintext),
  );
  return HYBRID + toB64url(concat(ephemeral.publicKey, kem.cipherText, nonce, ct));
}

function openHybrid(recipient: Keypair, boxed: string, context: string) {
  if (!recipient.kemSeed) throw new Error("This key cannot open the box.");
  const raw = fromB64url(boxed.slice(HYBRID.length));
  const ephPublic = raw.subarray(0, KEY);
  const kemCt = raw.subarray(KEY, KEY + KEM_CT);
  const kem = ml_kem768.keygen(recipient.kemSeed);
  const key = hybridKey(
    x25519.getSharedSecret(recipient.privateKey, ephPublic),
    ml_kem768.decapsulate(kemCt, kem.secretKey),
    [ephPublic, recipient.publicKey, kemCt, kem.publicKey],
  );
  const rest = raw.subarray(KEY + KEM_CT);
  return xchacha20poly1305(
    key,
    rest.subarray(0, NONCE),
    utf8(context),
  ).decrypt(rest.subarray(NONCE));
}

export function sealTo(
  recipient: Recipient,
  plaintext: Plaintext,
  context: string,
  ephemeral = newKeypair(),
  nonce: Uint8Array = randomBytes(NONCE),
  kemRandom: Uint8Array = randomBytes(KEY),
) {
  const recipientPublic = recipient.publicKey;
  if (recipient.kemPublic) {
    return sealHybrid(
      recipientPublic,
      recipient.kemPublic,
      plaintext,
      context,
      ephemeral,
      nonce,
      kemRandom,
    );
  }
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
  if (boxed.startsWith(HYBRID)) return openHybrid(recipient, boxed, context);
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

export const isSealed = (boxed: string) =>
  boxed.startsWith(SEALED) || boxed.startsWith(HYBRID);

export const isHybrid = (boxed: string) => boxed.startsWith(HYBRID);
