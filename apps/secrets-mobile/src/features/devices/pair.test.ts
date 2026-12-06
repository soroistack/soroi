import { newKeypair } from "@soroi/secrets-crypto";
import { describe, expect, it } from "vitest";
import {
  newCode,
  openPairBox,
  pairUrl,
  parsePairUrl,
  sealPairBox,
} from "~/features/devices/pair";

describe("pairing", () => {
  it("round-trips the QR and the secret key", () => {
    const eph = newKeypair();
    const offer = {
      deviceId: "0193b2a4-aaaa-7d2f-9a8b-1c2d3e4f5a6b",
      publicKey: eph.publicKey,
      code: newCode(),
    };
    const parsed = parsePairUrl(pairUrl(offer));
    expect(parsed).toEqual(offer);
    const secretKey = Uint8Array.from({ length: 16 }, (_, i) => i);
    const box = sealPairBox(parsed!, secretKey);
    expect(box.startsWith("s1.")).toBe(true);
    expect(openPairBox(eph, offer.deviceId, box)).toEqual(secretKey);
  });

  it("refuses a box made for another device", () => {
    const eph = newKeypair();
    const offer = { deviceId: "a", publicKey: eph.publicKey, code: "123456" };
    const box = sealPairBox(offer, new Uint8Array(16));
    expect(() => openPairBox(eph, "b", box)).toThrow();
  });

  it("rejects other codes", () => {
    expect(parsePairUrl("https://example.com")).toBeNull();
    expect(parsePairUrl("soroi-secrets://pair?d=x&k=AAAA&c=123456")).toBeNull();
    expect(parsePairUrl("soroi-secrets://pair?d=x&c=12")).toBeNull();
    expect(newCode()).toMatch(/^\d{6}$/);
  });
});
