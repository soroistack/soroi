/// <reference types="node" />
import {
  deriveAuk,
  kdf,
  openKeyset,
  parseKeyText,
  toB64url,
} from "@soroi/secrets-crypto";
import { describe, expect, it } from "vitest";

import vectors from "../../../../../packages/secrets-crypto/test-vectors.json";

const hex = (text: string) => Uint8Array.from(Buffer.from(text, "hex"));

// The phone runs Argon2id natively, then hands k1 to the package. These are the same steps on the spec's vectors.
describe("spec vectors on the unlock path", () => {
  it("derives k1 with the JS fallback", async () => {
    const k1 = await kdf(vectors.kdf.masterPassword, hex(vectors.kdf.salt));
    expect(Buffer.from(k1).toString("hex")).toBe(vectors.kdf.k1);
  });

  it("turns k1 and the typed secret key into the auk and opens the keyset", () => {
    const secretKey = parseKeyText(
      "A1",
      vectors.keyText.secretKeyText.toLowerCase(),
    );
    expect(secretKey).toEqual(hex(vectors.auk.secretKey));
    const auk = deriveAuk(
      hex(vectors.auk.k1),
      secretKey,
      vectors.auk.accountId,
    );
    expect(Buffer.from(auk).toString("hex")).toBe(vectors.auk.auk);
    const keys = openKeyset(
      auk,
      vectors.keyset.keyset,
      vectors.keyset.accountId,
    );
    expect(toB64url(keys.encPrivate)).toBe(
      toB64url(hex(vectors.keyset.encPrivate)),
    );
  });
});
