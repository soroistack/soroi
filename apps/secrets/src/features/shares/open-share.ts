import type { SharedSecret } from "~/features/shares/share-options";

function fromBase64Url(value: string) {
  const base64 = value.replaceAll("-", "+").replaceAll("_", "/");
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

// Runs in the browser. Opens a value that the server sealed with `seal()` (v1, AES-256-GCM).
// WebCrypto wants the auth tag after the ciphertext.
export async function openShare(sealed: string, key: string, shareId: string) {
  const [version, iv, tag, body] = sealed.split(".");
  if (version !== "v1" || !iv || !tag || body === undefined) {
    throw new Error("Unknown link format.");
  }
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    fromBase64Url(key),
    "AES-GCM",
    false,
    ["decrypt"],
  );
  const cipherText = fromBase64Url(body);
  const authTag = fromBase64Url(tag);
  const data = new Uint8Array(cipherText.length + authTag.length);
  data.set(cipherText);
  data.set(authTag, cipherText.length);
  const plain = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: fromBase64Url(iv),
      additionalData: new TextEncoder().encode(`share:${shareId}`),
    },
    cryptoKey,
    data,
  );
  return JSON.parse(new TextDecoder().decode(plain)) as SharedSecret;
}
