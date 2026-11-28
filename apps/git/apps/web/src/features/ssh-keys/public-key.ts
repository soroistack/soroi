import { createHash } from "node:crypto";

const keyTypes = new Set([
  "ssh-ed25519",
  "ssh-rsa",
  "ecdsa-sha2-nistp256",
  "ecdsa-sha2-nistp384",
  "ecdsa-sha2-nistp521",
  "sk-ssh-ed25519@openssh.com",
  "sk-ecdsa-sha2-nistp256@openssh.com",
]);

export interface PublicKey {
  type: string;
  // "type base64", without the comment.
  authorized: string;
  comment: string;
  // "SHA256:<base64>", the form `ssh-keygen -l` prints and gitd sends.
  fingerprint: string;
}

// Reads the length-prefixed strings of an SSH wire-format key. Null when the blob is cut short.
function wireStrings(blob: Buffer) {
  const parts: Buffer[] = [];
  let at = 0;
  while (at < blob.length) {
    if (at + 4 > blob.length) return null;
    const length = blob.readUInt32BE(at);
    at += 4;
    if (at + length > blob.length) return null;
    parts.push(blob.subarray(at, at + length));
    at += length;
  }
  return parts;
}

// Parses one line of a .pub file. Null when it is not a valid public key.
export function parsePublicKey(text: string): PublicKey | null {
  const [type = "", encoded = "", ...rest] = text.trim().split(/\s+/);
  if (!keyTypes.has(type) || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))
    return null;
  const blob = Buffer.from(encoded, "base64");
  const parts = wireStrings(blob);
  if (!parts || parts.length < 2 || parts[0]?.toString("latin1") !== type)
    return null;
  if (type === "ssh-ed25519" && (parts.length !== 2 || parts[1]?.length !== 32))
    return null;
  if (type === "ssh-rsa" && parts.length !== 3) return null;
  const digest = createHash("sha256")
    .update(blob)
    .digest("base64")
    .replace(/=+$/, "");
  return {
    type,
    authorized: `${type} ${blob.toString("base64")}`,
    comment: rest.join(" "),
    fingerprint: `SHA256:${digest}`,
  };
}
