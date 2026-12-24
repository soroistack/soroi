import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ed25519 } from "@noble/curves/ed25519.js";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import {
  accountKeypair,
  accountRecipient,
  deriveAuk,
  deriveRecoveryKey,
  fingerprint,
  formatKeyText,
  fromUtf8,
  inboxKemSeed,
  kdf,
  newKeypair,
  openItem,
  openKeyset,
  openSealed,
  openSym,
  parseKeyText,
  sealItem,
  sealKeyset,
  sealSym,
  sealTo,
  signKemBundle,
  signKeyBundle,
  toB64url,
  verifiedRecipient,
  verifyKeyBundle,
} from "./index";

const v = JSON.parse(
  readFileSync(new URL("../test-vectors.json", import.meta.url), "utf8"),
);
const hex = hexToBytes;

test("kdf matches the vector", async () => {
  const k1 = await kdf(v.kdf.masterPassword, hex(v.kdf.salt));
  assert.equal(bytesToHex(k1), v.kdf.k1);
});

test("auk and recovery key match", () => {
  const auk = deriveAuk(hex(v.auk.k1), hex(v.auk.secretKey), v.auk.accountId);
  assert.equal(bytesToHex(auk), v.auk.auk);
  const rk = deriveRecoveryKey(hex(v.recovery.recoveryCode), v.recovery.accountId);
  assert.equal(bytesToHex(rk), v.recovery.rk);
});

test("key text formats and parses, with Crockford misreads", () => {
  const text = formatKeyText("A1", hex(v.keyText.secretKey));
  assert.equal(text, v.keyText.secretKeyText);
  const sloppy = text.toLowerCase().replace(/-/g, " ").replace(/0/g, "o");
  assert.equal(bytesToHex(parseKeyText("A1", sloppy)), v.keyText.secretKey);
  assert.equal(
    formatKeyText("R1", hex(v.keyText.recoveryCode)),
    v.keyText.recoveryCodeText,
  );
  assert.throws(() => parseKeyText("R1", text));
});

test("symmetric box matches and opens only with its context", () => {
  const s = v.sealSym;
  assert.equal(sealSym(hex(s.key), s.plaintextUtf8, s.context, hex(s.nonce)), s.boxed);
  assert.equal(fromUtf8(openSym(hex(s.key), s.boxed, s.context)), s.plaintextUtf8);
  assert.throws(() => openSym(hex(s.key), s.boxed, "test:other"));
});

test("sealed box matches and opens with the recipient key", () => {
  const s = v.sealTo;
  const recipient = newKeypair(hex(s.recipientPrivate));
  assert.equal(bytesToHex(recipient.publicKey), s.recipientPublic);
  const boxed = sealTo(
    recipient,
    s.plaintextUtf8,
    s.context,
    newKeypair(hex(s.ephemeralPrivate)),
    hex(s.nonce),
  );
  assert.equal(boxed, s.boxed);
  assert.equal(fromUtf8(openSealed(recipient, s.boxed, s.context)), s.plaintextUtf8);
  assert.throws(() => openSealed(newKeypair(), s.boxed, s.context));
});

test("hybrid box matches and needs both private keys", () => {
  const s = v.sealHybrid;
  const keys = {
    encPrivate: hex(s.recipientPrivate),
    encPublic: newKeypair(hex(s.recipientPrivate)).publicKey,
    sigPrivate: hex(v.keyset.sigPrivate),
    sigPublic: hex(v.keyBundle.sigPublic),
  };
  const me = accountKeypair(keys);
  assert.equal(bytesToHex(me.kemSeed!), s.kemSeed);
  assert.equal(bytesToHex(accountRecipient(keys).kemPublic), s.kemPublic);
  const boxed = sealTo(
    accountRecipient(keys),
    s.plaintextUtf8,
    s.context,
    newKeypair(hex(s.ephemeralPrivate)),
    hex(s.nonce),
    hex(s.kemRandom),
  );
  assert.equal(boxed, s.boxed);
  assert.equal(fromUtf8(openSealed(me, boxed, s.context)), s.plaintextUtf8);
  assert.throws(() => openSealed(me, boxed, "test:other"));
  assert.throws(() => openSealed({ ...me, kemSeed: undefined }, boxed, s.context));
  assert.throws(() => openSealed({ ...me, kemSeed: new Uint8Array(64) }, boxed, s.context));
  assert.throws(() => openSealed({ ...newKeypair(), kemSeed: me.kemSeed }, boxed, s.context));
});

test("a member's ML-KEM key counts only with their signature", () => {
  const s = v.keyBundle;
  const keys = {
    encPrivate: hex(v.keyset.encPrivate),
    encPublic: hex(s.encPublic),
    sigPrivate: hex(s.sigPrivate),
    sigPublic: hex(s.sigPublic),
  };
  assert.equal(signKemBundle(keys, s.accountId), s.kemSignature);
  const row = {
    encPublic: toB64url(keys.encPublic),
    sigPublic: toB64url(keys.sigPublic),
    keyBundleSig: s.signature,
    kemPublic: toB64url(accountRecipient(keys).kemPublic),
    kemSig: s.kemSignature,
  };
  assert.deepEqual(verifiedRecipient(row, s.accountId), accountRecipient(keys));
  assert.equal(verifiedRecipient({ ...row, kemSig: s.signature }, s.accountId), null);
  assert.deepEqual(verifiedRecipient({ ...row, kemPublic: null, kemSig: null }, s.accountId), {
    publicKey: keys.encPublic,
  });
});

test("inbox ML-KEM seed matches", () => {
  const s = v.inboxKem;
  assert.equal(bytesToHex(inboxKemSeed(hex(s.vaultKey), s.vaultId, s.keyVersion)), s.seed);
});

test("keyset matches and opens back to the same keys", () => {
  const s = v.keyset;
  const encPrivate = hex(s.encPrivate);
  const sigPrivate = hex(s.sigPrivate);
  const keys = {
    encPrivate,
    encPublic: newKeypair(encPrivate).publicKey,
    sigPrivate,
    sigPublic: ed25519.getPublicKey(sigPrivate),
  };
  assert.equal(sealKeyset(hex(s.auk), keys, s.accountId, hex(s.nonce)), s.keyset);
  const opened = openKeyset(hex(s.auk), s.keyset, s.accountId);
  assert.deepEqual(opened, keys);
});

test("key bundle signature and fingerprint match", () => {
  const s = v.keyBundle;
  const sigPrivate = hex(s.sigPrivate);
  const keys = {
    encPrivate: new Uint8Array(32),
    encPublic: hex(s.encPublic),
    sigPrivate,
    sigPublic: hex(s.sigPublic),
  };
  assert.equal(signKeyBundle(keys, s.accountId), s.signature);
  assert.equal(fingerprint(keys.sigPublic), s.fingerprint);
  const bundle = { encPublic: keys.encPublic, sigPublic: keys.sigPublic, signature: s.signature };
  assert.ok(verifyKeyBundle(bundle, s.accountId));
  assert.ok(!verifyKeyBundle({ ...bundle, encPublic: newKeypair().publicKey }, s.accountId));
});

test("item blob matches, and inbox items open with the inbox key", () => {
  const s = v.item;
  const ref = { vaultId: s.vaultId, itemId: s.itemId, version: s.version };
  assert.equal(sealItem(hex(s.vaultKey), ref, s.data, hex(s.nonce)), s.blob);
  const inbox = newKeypair();
  const keys = { vaultKey: hex(s.vaultKey), inbox: () => inbox };
  assert.deepEqual(openItem(keys, ref, s.blob), s.data);
  const fromAgent = sealTo(inbox, JSON.stringify(s.data), `item:${s.vaultId}:${s.itemId}:${s.version}`);
  assert.deepEqual(openItem(keys, ref, fromAgent), s.data);
  assert.throws(() => openItem(keys, { ...ref, version: 4 }, s.blob));
});
