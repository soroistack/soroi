import { bytesToHex } from "@noble/hashes/utils.js";
import {
  accountKemSeed,
  accountRecipient,
  attestationObject,
  coseKey,
  deriveAuk,
  deriveRecoveryKey,
  fingerprint,
  formatKeyText,
  inboxKemSeed,
  kdf,
  kemPublicOf,
  KDF_PARAMS,
  newKeypair,
  newPasskey,
  passkeyAuthData,
  passkeyCreateAuthData,
  passkeyPublicKey,
  passkeySpki,
  PASSKEY_AAGUID,
  sealItem,
  signAssertion,
  sealKeyset,
  sealSym,
  sealTo,
  signKemBundle,
  signKeyBundle,
  toB64url,
  type AccountKeys,
  type ItemData,
} from "../src/index";
import { ed25519 } from "@noble/curves/ed25519.js";

// Fixed inputs. Every implementation must produce the same outputs from them.
const fill = (start: number, length: number) =>
  Uint8Array.from({ length }, (_, i) => (start + i) & 0xff);

const accountId = "0193b2a4-5c1e-7d2f-9a8b-1c2d3e4f5a6b";
const masterPassword = "Pässwörd ﬁx 2026";
const salt = fill(0x10, 16);
const secretKey = fill(0x20, 16);
const recoveryCode = fill(0x30, 16);
const symKey = fill(0x40, 32);
const nonce = fill(0x60, 24);
const recipientPrivate = fill(0x80, 32);
const ephemeralPrivate = fill(0xa0, 32);
const encPrivate = fill(0xc0, 32);
const sigPrivate = fill(0xe0, 32);
const kemRandom = fill(0xd0, 32);

const keys: AccountKeys = {
  encPrivate,
  encPublic: newKeypair(encPrivate).publicKey,
  sigPrivate,
  sigPublic: ed25519.getPublicKey(sigPrivate),
};

const item: ItemData = {
  kind: "login",
  name: "GitHub",
  urls: ["https://github.com"],
  username: "kaarel",
  fields: [
    { id: "password", label: "Password", type: "secret", value: "hunter2" },
  ],
  notes: "",
  tags: [],
};
const itemRef = {
  vaultId: "0193b2a4-0000-7000-8000-000000000001",
  itemId: "0193b2a4-0000-7000-8000-000000000002",
  version: 3,
};

const passkey = newPasskey(
  {
    rpId: "webauthn.io",
    rpName: "WebAuthn.io",
    userHandle: fill(0x70, 16),
    userName: "kaarel",
    userDisplayName: "Kaarel",
  },
  fill(0x50, 32),
  fill(0x90, 16),
  "2026-12-11T10:00:00.000Z",
);
const passkeyItem: ItemData = { ...item, name: "WebAuthn.io", urls: ["https://webauthn.io"], fields: [], passkeys: [passkey] };
const clientDataHash = fill(0xb0, 32);
const createAuthData = passkeyCreateAuthData(passkey);
const getAuthData = passkeyAuthData(passkey);

const k1 = await kdf(masterPassword, salt);
const auk = deriveAuk(k1, secretKey, accountId);
const recipient = newKeypair(recipientPrivate);

const vectors = {
  about:
    "Soroi Secrets v1 test vectors. Inputs in hex unless noted. See SPEC.md.",
  kdf: {
    params: KDF_PARAMS,
    masterPassword,
    salt: bytesToHex(salt),
    k1: bytesToHex(k1),
  },
  auk: {
    k1: bytesToHex(k1),
    secretKey: bytesToHex(secretKey),
    accountId,
    auk: bytesToHex(auk),
  },
  recovery: {
    recoveryCode: bytesToHex(recoveryCode),
    accountId,
    rk: bytesToHex(deriveRecoveryKey(recoveryCode, accountId)),
  },
  keyText: {
    secretKey: bytesToHex(secretKey),
    secretKeyText: formatKeyText("A1", secretKey),
    recoveryCode: bytesToHex(recoveryCode),
    recoveryCodeText: formatKeyText("R1", recoveryCode),
  },
  sealSym: {
    key: bytesToHex(symKey),
    nonce: bytesToHex(nonce),
    context: "test:sym",
    plaintextUtf8: "hello, vault ✓",
    boxed: sealSym(symKey, "hello, vault ✓", "test:sym", nonce),
  },
  sealTo: {
    recipientPrivate: bytesToHex(recipientPrivate),
    recipientPublic: bytesToHex(recipient.publicKey),
    ephemeralPrivate: bytesToHex(ephemeralPrivate),
    nonce: bytesToHex(nonce),
    context: "test:sealed",
    plaintextUtf8: "for your eyes only",
    boxed: sealTo(
      recipient,
      "for your eyes only",
      "test:sealed",
      newKeypair(ephemeralPrivate),
      nonce,
    ),
  },
  sealHybrid: {
    recipientPrivate: bytesToHex(encPrivate),
    kemSeed: bytesToHex(accountKemSeed(keys)),
    kemPublic: bytesToHex(kemPublicOf(accountKemSeed(keys))),
    ephemeralPrivate: bytesToHex(ephemeralPrivate),
    kemRandom: bytesToHex(kemRandom),
    nonce: bytesToHex(nonce),
    context: "test:hybrid",
    plaintextUtf8: "for your eyes only, in 2050 too",
    boxed: sealTo(
      accountRecipient(keys),
      "for your eyes only, in 2050 too",
      "test:hybrid",
      newKeypair(ephemeralPrivate),
      nonce,
      kemRandom,
    ),
  },
  inboxKem: {
    vaultKey: bytesToHex(symKey),
    vaultId: itemRef.vaultId,
    keyVersion: 2,
    seed: bytesToHex(inboxKemSeed(symKey, itemRef.vaultId, 2)),
  },
  keyset: {
    auk: bytesToHex(auk),
    accountId,
    encPrivate: bytesToHex(encPrivate),
    sigPrivate: bytesToHex(sigPrivate),
    nonce: bytesToHex(nonce),
    json: JSON.stringify({
      encPrivate: toB64url(encPrivate),
      sigPrivate: toB64url(sigPrivate),
    }),
    keyset: sealKeyset(auk, keys, accountId, nonce),
  },
  keyBundle: {
    accountId,
    sigPrivate: bytesToHex(sigPrivate),
    sigPublic: bytesToHex(keys.sigPublic),
    encPublic: bytesToHex(keys.encPublic),
    signature: signKeyBundle(keys, accountId),
    fingerprint: fingerprint(keys.sigPublic),
    kemSignature: signKemBundle(keys, accountId),
  },
  item: {
    vaultKey: bytesToHex(symKey),
    ...itemRef,
    nonce: bytesToHex(nonce),
    data: item,
    json: JSON.stringify(item),
    blob: sealItem(symKey, itemRef, item, nonce),
  },
  passkey: {
    about: "ES256. privateKey is PKCS#8 base64url. Hex for the rest. Signatures are RFC 6979, low S, DER.",
    scalar: bytesToHex(fill(0x50, 32)),
    aaguid: PASSKEY_AAGUID,
    passkey,
    publicKey: bytesToHex(passkeyPublicKey(passkey)),
    spki: bytesToHex(passkeySpki(passkeyPublicKey(passkey))),
    coseKey: bytesToHex(coseKey(passkeyPublicKey(passkey))),
    createAuthData: bytesToHex(createAuthData),
    attestationObject: bytesToHex(attestationObject(createAuthData)),
    getAuthData: bytesToHex(getAuthData),
    clientDataHash: bytesToHex(clientDataHash),
    signature: bytesToHex(signAssertion(passkey, getAuthData, clientDataHash)),
    vaultKey: bytesToHex(symKey),
    ...itemRef,
    nonce: bytesToHex(nonce),
    json: JSON.stringify(passkeyItem),
    blob: sealItem(symKey, itemRef, passkeyItem, nonce),
  },
};

console.log(JSON.stringify(vectors, null, 2));

