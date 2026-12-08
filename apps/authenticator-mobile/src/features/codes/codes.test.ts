import { newKey } from "@soroi/secrets-crypto";
import { describe, expect, it } from "vitest";
import {
  addCodes,
  openCodes,
  sealCodes,
  searchCodes,
} from "~/features/codes/codes";

const code = (
  issuer: string,
  account: string,
  secret = "JBSWY3DPEHPK3PXP",
) => ({
  otp: `otpauth://totp/${issuer}:${account}?secret=${secret}&issuer=${issuer}`,
  issuer,
  account,
});

describe("codes", () => {
  it("adds each key once", () => {
    let id = 0;
    const first = addCodes(
      [],
      [code("GitHub", "kaarel"), code("GitHub", "kaarel")],
      () => String(++id),
    );
    expect(first.added).toBe(1);
    const second = addCodes(
      first.list,
      [code("GitHub", "other"), code("Example", "me", "GEZDGNBVGY3TQOJQ")],
      () => String(++id),
    );
    expect(second.added).toBe(1);
    expect(searchCodes(second.list, "").map((c) => c.issuer)).toEqual([
      "Example",
      "GitHub",
    ]);
    expect(searchCodes(second.list, "kaar").map((c) => c.issuer)).toEqual([
      "GitHub",
    ]);
  });

  it("seals and opens the local file", () => {
    const key = newKey();
    const { list } = addCodes([], [code("GitHub", "kaarel")], () => "a");
    const blob = sealCodes(key, list);
    expect(blob.startsWith("x1.")).toBe(true);
    expect(openCodes(key, blob)).toEqual(list);
    expect(() => openCodes(newKey(), blob)).toThrow();
  });
});
