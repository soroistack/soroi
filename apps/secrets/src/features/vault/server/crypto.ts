import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// AES-256-GCM. A sealed value is "v1.<iv>.<tag>.<ciphertext>" in base64url.
// The version prefix lets a later key or algorithm change read old rows.
const VERSION = "v1";

export function newKey() {
  return randomBytes(32);
}

// `context` is authenticated but not stored. A sealed value only opens with the same context,
// so a ciphertext copied to another row fails to open.
export function seal(key: Buffer, plaintext: string, context: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(context));
  const body = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  return [VERSION, iv, cipher.getAuthTag(), body]
    .map((part) =>
      typeof part === "string" ? part : part.toString("base64url"),
    )
    .join(".");
}

export function open(key: Buffer, sealed: string, context: string) {
  const [version, iv, tag, body] = sealed.split(".");
  if (version !== VERSION || !iv || !tag || body === undefined) {
    throw new Error("Unknown sealed value format.");
  }
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(iv, "base64url"),
  );
  decipher.setAAD(Buffer.from(context));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(body, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

export function wrapKey(masterKey: Buffer, dataKey: Buffer, projectId: string) {
  return seal(
    masterKey,
    dataKey.toString("base64"),
    `project-key:${projectId}`,
  );
}

export function unwrapKey(
  masterKey: Buffer,
  wrapped: string,
  projectId: string,
) {
  return Buffer.from(
    open(masterKey, wrapped, `project-key:${projectId}`),
    "base64",
  );
}
