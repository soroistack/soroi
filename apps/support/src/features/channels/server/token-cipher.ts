import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { env } from "~/platform/env";

const VERSION = "v1";

function key() {
  if (!env.CHANNEL_TOKEN_KEY) throw new Error("CHANNEL_TOKEN_KEY is not set.");
  return Buffer.from(env.CHANNEL_TOKEN_KEY, "base64");
}

export function encryptText(text: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return [VERSION, iv, cipher.getAuthTag(), data]
    .map((part) => (typeof part === "string" ? part : part.toString("base64")))
    .join(":");
}

/** Throws when the text was changed or another key made it. */
export function decryptText(value: string) {
  const [version, iv, tag, data] = value.split(":");
  if (version !== VERSION || !iv || !tag || data === undefined)
    throw new Error("Unknown cipher text.");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key(),
    Buffer.from(iv, "base64"),
    { authTagLength: 16 },
  );
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(data, "base64")),
    decipher.final(),
  ]).toString("utf8");
}
