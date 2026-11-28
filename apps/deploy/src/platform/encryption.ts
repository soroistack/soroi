import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

declare const secretBrand: unique symbol;

// A decrypted value. The brand stops it from being returned through tRPC by accident.
export type Secret = string & { readonly [secretBrand]: true };

interface EncryptionKey {
  version: string;
  key: Buffer;
}

function parseKeys(entries: string[]): [EncryptionKey, ...EncryptionKey[]] {
  const keys = entries.map((entry) => {
    const [version, encoded] = entry.split(/:(.+)/);
    const key = Buffer.from(encoded ?? "", "base64");
    if (!version || key.length !== 32) {
      throw new Error(
        `Encryption key "${version}" must be 32 bytes, base64-encoded.`,
      );
    }
    return { version, key };
  });
  const [first, ...rest] = keys;
  if (!first) throw new Error("At least one encryption key is required.");
  return [first, ...rest];
}

// Stored format: "<version>:<iv>:<tag>:<ciphertext>", each part base64. The first key encrypts. All keys decrypt.
export function createEncryption(keyEntries: string[]) {
  const keys = parseKeys(keyEntries);
  const current = keys[0];

  function encrypt(plaintext: string) {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", current.key, iv);
    const ciphertext = Buffer.concat([
      cipher.update(plaintext, "utf8"),
      cipher.final(),
    ]);
    return [current.version, iv, cipher.getAuthTag(), ciphertext]
      .map((part) =>
        typeof part === "string" ? part : part.toString("base64"),
      )
      .join(":");
  }

  function decrypt(stored: string) {
    const [version, iv, tag, ciphertext] = stored.split(":");
    const key = keys.find((candidate) => candidate.version === version);
    if (!key || !iv || !tag || ciphertext === undefined) {
      throw new Error(`Cannot decrypt value with key version "${version}".`);
    }
    const decipher = createDecipheriv(
      "aes-256-gcm",
      key.key,
      Buffer.from(iv, "base64"),
    );
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(ciphertext, "base64")),
      decipher.final(),
    ]).toString("utf8");
    return plaintext as Secret;
  }

  function needsReencryption(stored: string) {
    return !stored.startsWith(`${current.version}:`);
  }

  return {
    encrypt,
    decrypt,
    needsReencryption,
    // Key versions that still decrypt but no longer encrypt. Re-encrypt their values, then remove them.
    retiredVersions: keys.slice(1).map((key) => key.version),
  };
}

export function generateToken(prefix: string) {
  return `${prefix}_${randomBytes(32).toString("base64url")}`;
}

// Hashes for tokens we only need to compare (MCP tokens, agent tokens). They are never decrypted.
export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function tokenMatchesHash(token: string, hash: string) {
  const actual = Buffer.from(hashToken(token), "hex");
  const expected = Buffer.from(hash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
