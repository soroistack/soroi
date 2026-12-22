import assert from "node:assert/strict";
import { createPrivateKey, createPublicKey, verify } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import {
  attestationObject,
  coseKey,
  fromB64url,
  newPasskey,
  openItem,
  passkeyAuthData,
  passkeyCreateAuthData,
  passkeyPublicKey,
  passkeySpki,
  pkcs8FromScalar,
  scalarFromPkcs8,
  sealItem,
  signAssertion,
  type Passkey,
} from "./index";

const v = JSON.parse(
  readFileSync(new URL("../test-vectors.json", import.meta.url), "utf8"),
).passkey;
const hex = hexToBytes;
const passkey: Passkey = v.passkey;

test("passkey matches the vector", () => {
  const made = newPasskey(
    {
      rpId: passkey.rpId,
      rpName: passkey.rpName,
      userHandle: fromB64url(passkey.userHandle),
      userName: passkey.userName,
      userDisplayName: passkey.userDisplayName,
    },
    hex(v.scalar),
    fromB64url(passkey.credentialId),
    passkey.createdAt,
  );
  assert.deepEqual(made, passkey);
  assert.equal(bytesToHex(passkeyPublicKey(passkey)), v.publicKey);
  assert.equal(bytesToHex(passkeySpki(passkeyPublicKey(passkey))), v.spki);
  assert.equal(bytesToHex(coseKey(passkeyPublicKey(passkey))), v.coseKey);
});

test("authenticator data, attestation and signature match", () => {
  const created = passkeyCreateAuthData(passkey);
  assert.equal(bytesToHex(created), v.createAuthData);
  assert.equal(bytesToHex(attestationObject(created)), v.attestationObject);
  const authData = passkeyAuthData(passkey);
  assert.equal(bytesToHex(authData), v.getAuthData);
  const signature = signAssertion(passkey, authData, hex(v.clientDataHash));
  assert.equal(bytesToHex(signature), v.signature);
});

test("OpenSSL reads the key and accepts the signature", () => {
  const key = createPrivateKey({
    key: Buffer.from(fromB64url(passkey.privateKey)),
    format: "der",
    type: "pkcs8",
  });
  const spki = createPublicKey(key).export({ format: "der", type: "spki" });
  assert.equal(bytesToHex(spki), v.spki);
  const signed = Buffer.concat([hex(v.getAuthData), hex(v.clientDataHash)]);
  assert.ok(verify("sha256", signed, createPublicKey(key), hex(v.signature)));
});

test("the short PKCS#8 form reads the same scalar", () => {
  const scalar = hex(v.scalar);
  assert.deepEqual(scalarFromPkcs8(pkcs8FromScalar(scalar)), scalar);
  const shortPkcs8 = hex(
    "3041020100301306072a8648ce3d020106082a8648ce3d030107042730250201010420" +
      v.scalar,
  );
  assert.deepEqual(scalarFromPkcs8(shortPkcs8), scalar);
  assert.throws(() => scalarFromPkcs8(scalar));
});

test("an item with passkeys seals and opens", () => {
  const ref = { vaultId: v.vaultId, itemId: v.itemId, version: v.version };
  const data = JSON.parse(v.json);
  assert.equal(sealItem(hex(v.vaultKey), ref, data, hex(v.nonce)), v.blob);
  const opened = openItem(
    { vaultKey: hex(v.vaultKey), inbox: () => assert.fail() },
    ref,
    v.blob,
  );
  assert.deepEqual(opened.passkeys, [passkey]);
});
