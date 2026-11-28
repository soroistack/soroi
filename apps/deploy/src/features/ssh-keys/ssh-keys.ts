import { z } from "zod/v4";
import { MAX_RESOURCE_NAME_LENGTH } from "~/features/cloud-resources/cloud-resources";

const KEY_ALGORITHMS = {
  "ssh-ed25519": "ED25519",
  "ssh-rsa": "RSA",
  "ecdsa-sha2-nistp256": "ECDSA",
  "ecdsa-sha2-nistp384": "ECDSA",
  "ecdsa-sha2-nistp521": "ECDSA",
} as const;

type KeyType = keyof typeof KEY_ALGORITHMS;

export const MIN_RSA_BITS = 2048;

export interface PublicKeyInfo {
  type: KeyType;
  algorithm: (typeof KEY_ALGORITHMS)[KeyType];
  // The key in one line: "<type> <base64> <comment>". Whitespace is normalized.
  normalized: string;
  // "<type> <base64>" without the comment. Two keys are the same key when this matches.
  identity: string;
  comment: string | null;
  bits: number | null;
}

function isKeyType(value: string): value is KeyType {
  return Object.hasOwn(KEY_ALGORITHMS, value);
}

function decodeBase64(value: string) {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value) || value.length % 4 !== 0) {
    return null;
  }
  try {
    return Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
  } catch {
    return null;
  }
}

// Reads the SSH wire format: a big-endian uint32 length, then that many bytes.
function readFields(bytes: Uint8Array) {
  const fields: Uint8Array[] = [];
  let offset = 0;
  while (offset < bytes.length) {
    if (offset + 4 > bytes.length) return null;
    const length =
      ((bytes[offset] ?? 0) << 24) |
      ((bytes[offset + 1] ?? 0) << 16) |
      ((bytes[offset + 2] ?? 0) << 8) |
      (bytes[offset + 3] ?? 0);
    offset += 4;
    if (length < 0 || offset + length > bytes.length) return null;
    fields.push(bytes.subarray(offset, offset + length));
    offset += length;
  }
  return fields;
}

function text(bytes: Uint8Array | undefined) {
  return bytes ? String.fromCharCode(...bytes) : "";
}

function mpintBits(bytes: Uint8Array | undefined) {
  if (!bytes) return 0;
  let start = 0;
  while (start < bytes.length && bytes[start] === 0) start += 1;
  const first = bytes[start];
  if (first === undefined) return 0;
  return (bytes.length - start - 1) * 8 + (32 - Math.clz32(first));
}

// Checks an OpenSSH public key line (the .pub file) for ED25519, RSA and ECDSA keys.
export function parseOpenSshPublicKey(
  input: string,
): { ok: true; key: PublicKeyInfo } | { ok: false; reason: string } {
  const value = input.trim();
  if (value.includes("PRIVATE KEY")) {
    return {
      ok: false,
      reason: "This is a private key. Paste the public key from the .pub file.",
    };
  }
  if (/[\r\n]/.test(value)) {
    return { ok: false, reason: "Paste the key as one line." };
  }
  const [type = "", data = "", ...rest] = value.split(/\s+/);
  if (!isKeyType(type)) {
    return {
      ok: false,
      reason:
        "Use an OpenSSH public key that starts with ssh-ed25519, ssh-rsa or ecdsa-sha2-.",
    };
  }
  const bytes = decodeBase64(data);
  const fields = bytes ? readFields(bytes) : null;
  if (!fields || text(fields[0]) !== type) {
    return {
      ok: false,
      reason: "The key data is damaged. Copy the key again.",
    };
  }

  let bits: number | null = null;
  if (type === "ssh-ed25519") {
    if (fields.length !== 2 || fields[1]?.length !== 32) {
      return {
        ok: false,
        reason: "The key data is damaged. Copy the key again.",
      };
    }
  } else if (type === "ssh-rsa") {
    if (fields.length !== 3) {
      return {
        ok: false,
        reason: "The key data is damaged. Copy the key again.",
      };
    }
    bits = mpintBits(fields[2]);
    if (bits < MIN_RSA_BITS) {
      return {
        ok: false,
        reason: `RSA keys need at least ${MIN_RSA_BITS} bits. This key has ${bits}. Use an ED25519 key.`,
      };
    }
  } else if (
    fields.length !== 3 ||
    text(fields[1]) !== type.slice("ecdsa-sha2-".length)
  ) {
    return {
      ok: false,
      reason: "The key data is damaged. Copy the key again.",
    };
  }

  const comment = rest.join(" ") || null;
  const identity = `${type} ${data}`;
  return {
    ok: true,
    key: {
      type,
      algorithm: KEY_ALGORITHMS[type],
      identity,
      normalized: comment ? `${identity} ${comment}` : identity,
      comment,
      bits,
    },
  };
}

export const sshKeyNameSchema = z
  .string()
  .trim()
  .min(1, "Enter a name.")
  .max(
    MAX_RESOURCE_NAME_LENGTH,
    `Use at most ${MAX_RESOURCE_NAME_LENGTH} characters.`,
  )
  .regex(/^[^\p{Cc}]+$/u, "Remove control characters from the name.");

export const publicKeySchema = z
  .string()
  .max(16_384, "This key is too long.")
  .transform((value, ctx) => {
    const parsed = parseOpenSshPublicKey(value);
    if (!parsed.ok) {
      ctx.addIssue({ code: "custom", message: parsed.reason });
      return z.NEVER;
    }
    return parsed.key.normalized;
  });

export const createSshKeyInput = z.object({
  name: sshKeyNameSchema,
  publicKey: publicKeySchema,
});

export const deleteSshKeyInput = z.object({ id: z.uuid() });

export const SSH_KEY_OPERATIONS = ["ssh_key.create", "ssh_key.delete"] as const;

export const planSshKeyInput = z.discriminatedUnion("operation", [
  z.object({
    operation: z.literal("ssh_key.create"),
    input: createSshKeyInput,
  }),
  z.object({
    operation: z.literal("ssh_key.delete"),
    input: deleteSshKeyInput,
  }),
]);
