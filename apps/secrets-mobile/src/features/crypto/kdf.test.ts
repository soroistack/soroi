/// <reference types="node" />
import { fromB64url, toB64url } from "@soroi/secrets-crypto";
import { describe, expect, it } from "vitest";
import { fromBase64, toBase64 } from "~/features/crypto/base64";

describe("base64 for native code", () => {
  it("round-trips every length", () => {
    for (let length = 0; length < 40; length++) {
      const bytes = Uint8Array.from(
        { length },
        (_, i) => (i * 37 + length) & 255,
      );
      expect(fromBase64(toBase64(bytes))).toEqual(bytes);
      expect(toBase64(bytes)).toBe(Buffer.from(bytes).toString("base64"));
      expect(toB64url(fromBase64(toBase64(bytes)))).toBe(toB64url(bytes));
    }
  });

  it("reads what Buffer writes", () => {
    const bytes = fromB64url("YGFiY2RlZmdoaWprbG1ub3BxcnN0dXZ3");
    expect(fromBase64(Buffer.from(bytes).toString("base64"))).toEqual(bytes);
  });
});
