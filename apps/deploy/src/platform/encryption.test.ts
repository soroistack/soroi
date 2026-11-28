import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  createEncryption,
  generateToken,
  hashToken,
  tokenMatchesHash,
} from "~/platform/encryption";

const keyEntry = (version: string) =>
  `${version}:${randomBytes(32).toString("base64")}`;

describe("createEncryption", () => {
  it("round-trips a value", () => {
    const encryption = createEncryption([keyEntry("v1")]);
    const stored = encryption.encrypt("hcloud-token-123");
    expect(stored).not.toContain("hcloud-token-123");
    expect(stored.startsWith("v1:")).toBe(true);
    expect(encryption.decrypt(stored)).toBe("hcloud-token-123");
  });

  it("uses a new IV for every value", () => {
    const encryption = createEncryption([keyEntry("v1")]);
    expect(encryption.encrypt("same")).not.toBe(encryption.encrypt("same"));
  });

  it("decrypts values made with an older key after rotation", () => {
    const v1 = keyEntry("v1");
    const stored = createEncryption([v1]).encrypt("old secret");
    const rotated = createEncryption([keyEntry("v2"), v1]);
    expect(rotated.decrypt(stored)).toBe("old secret");
    expect(rotated.needsReencryption(stored)).toBe(true);
    expect(rotated.needsReencryption(rotated.encrypt("new"))).toBe(false);
  });

  it("rejects a tampered ciphertext", () => {
    const encryption = createEncryption([keyEntry("v1")]);
    const [version, iv, tag, ciphertext = ""] = encryption
      .encrypt("value")
      .split(":");
    const flipped = Buffer.from(ciphertext, "base64");
    flipped.writeUInt8(flipped.readUInt8(0) ^ 1, 0);
    expect(() =>
      encryption.decrypt(
        [version, iv, tag, flipped.toString("base64")].join(":"),
      ),
    ).toThrow();
  });

  it("rejects an unknown key version", () => {
    const stored = createEncryption([keyEntry("v1")]).encrypt("value");
    expect(() => createEncryption([keyEntry("v9")]).decrypt(stored)).toThrow(
      /v1/,
    );
  });

  it("rejects keys that are not 32 bytes", () => {
    expect(() => createEncryption(["v1:c2hvcnQ="])).toThrow(/32 bytes/);
  });
});

describe("token hashing", () => {
  it("matches only the original token", () => {
    const token = generateToken("orb");
    expect(token.startsWith("orb_")).toBe(true);
    const hash = hashToken(token);
    expect(tokenMatchesHash(token, hash)).toBe(true);
    expect(tokenMatchesHash(`${token}x`, hash)).toBe(false);
  });
});
