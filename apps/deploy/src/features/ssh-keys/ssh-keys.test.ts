import { describe, expect, it } from "vitest";
import {
  createSshKeyInput,
  parseOpenSshPublicKey,
} from "~/features/ssh-keys/ssh-keys";

function field(bytes: Uint8Array | string) {
  const data =
    typeof bytes === "string" ? new TextEncoder().encode(bytes) : bytes;
  const out = new Uint8Array(4 + data.length);
  new DataView(out.buffer).setUint32(0, data.length);
  out.set(data, 4);
  return out;
}

function blob(...fields: Uint8Array[]) {
  const total = fields.reduce((sum, item) => sum + item.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const item of fields) {
    out.set(item, offset);
    offset += item.length;
  }
  return Buffer.from(out).toString("base64");
}

function filled(length: number, value = 7) {
  return new Uint8Array(length).fill(value);
}

// The RSA modulus as an SSH mpint: a leading zero byte keeps it positive.
function modulus(bits: number) {
  const bytes = new Uint8Array(bits / 8 + 1).fill(0xff);
  bytes[0] = 0;
  return bytes;
}

const ed25519 = `ssh-ed25519 ${blob(field("ssh-ed25519"), field(filled(32)))}`;
const rsa = (bits: number) =>
  `ssh-rsa ${blob(field("ssh-rsa"), field(new Uint8Array([1, 0, 1])), field(modulus(bits)))}`;
const ecdsa = `ecdsa-sha2-nistp256 ${blob(field("ecdsa-sha2-nistp256"), field("nistp256"), field(filled(65, 4)))}`;

describe("parseOpenSshPublicKey", () => {
  it("accepts ED25519 keys and keeps the comment", () => {
    const result = parseOpenSshPublicKey(`  ${ed25519}   kaarel@laptop  `);
    expect(result).toMatchObject({
      ok: true,
      key: {
        type: "ssh-ed25519",
        algorithm: "ED25519",
        comment: "kaarel@laptop",
        normalized: `${ed25519} kaarel@laptop`,
        identity: ed25519,
      },
    });
  });

  it("accepts comments with spaces", () => {
    const result = parseOpenSshPublicKey(`${ed25519} work  laptop`);
    expect(result.ok && result.key.comment).toBe("work laptop");
  });

  it("accepts RSA keys of 2048 bits and more", () => {
    for (const bits of [2048, 4096]) {
      const result = parseOpenSshPublicKey(rsa(bits));
      expect(result).toMatchObject({
        ok: true,
        key: { algorithm: "RSA", bits },
      });
    }
  });

  it("rejects short RSA keys", () => {
    const result = parseOpenSshPublicKey(rsa(1024));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain("2048");
  });

  it("accepts ECDSA keys", () => {
    expect(parseOpenSshPublicKey(ecdsa)).toMatchObject({
      ok: true,
      key: { algorithm: "ECDSA", comment: null },
    });
  });

  it.each([
    ["an empty string", ""],
    ["an unknown type", `ssh-dss ${blob(field("ssh-dss"))}`],
    ["bad base64", "ssh-ed25519 not*base64"],
    ["a type that does not match the data", `ssh-rsa ${ed25519.split(" ")[1]}`],
    [
      "a truncated key",
      `ssh-ed25519 ${blob(field("ssh-ed25519"), field(filled(31)))}`,
    ],
    ["a key with two lines", `${ed25519}\n${ed25519}`],
    [
      "an ECDSA key with the wrong curve",
      `ecdsa-sha2-nistp256 ${blob(field("ecdsa-sha2-nistp256"), field("nistp384"), field(filled(97, 4)))}`,
    ],
  ])("rejects %s", (_label, value) => {
    expect(parseOpenSshPublicKey(value).ok).toBe(false);
  });

  it("tells the user when they paste a private key", () => {
    const result = parseOpenSshPublicKey(
      "-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaA==\n-----END OPENSSH PRIVATE KEY-----",
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain("private key");
  });
});

describe("createSshKeyInput", () => {
  it("normalizes the key and trims the name", () => {
    expect(
      createSshKeyInput.parse({
        name: " laptop ",
        publicKey: `${ed25519}  me`,
      }),
    ).toEqual({ name: "laptop", publicKey: `${ed25519} me` });
  });

  it("parses its own output again to the same value", () => {
    const once = createSshKeyInput.parse({ name: "a", publicKey: ed25519 });
    expect(createSshKeyInput.parse(once)).toEqual(once);
  });

  it("rejects long names", () => {
    expect(
      createSshKeyInput.safeParse({ name: "a".repeat(56), publicKey: ed25519 })
        .success,
    ).toBe(false);
  });
});
