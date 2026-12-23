import { describe, expect, it } from "vitest";
import {
  addScanned,
  NOTHING_SCANNED,
  singleCode,
} from "~/features/import/scanned-codes";

const varint = (value: number) => {
  const out: number[] = [];
  while (value >= 0x80) {
    out.push((value & 0x7f) | 0x80);
    value = Math.floor(value / 128);
  }
  out.push(value);
  return out;
};
const field = (n: number, bytes: number[]) => [
  ...varint(n * 8 + 2),
  ...varint(bytes.length),
  ...bytes,
];
const text = (s: string) => [...new TextEncoder().encode(s)];

describe("addScanned", () => {
  it("reads export and setup QR codes once each", () => {
    const entry = [
      ...field(1, text("12345678901234567890")),
      ...field(2, text("kaarel")),
      ...field(3, text("GitHub")),
      6 << 3,
      2,
    ];
    const base64 = btoa(String.fromCharCode(...field(1, entry)));
    const link = `otpauth-migration://offline?data=${encodeURIComponent(base64)}`;
    let list = addScanned(NOTHING_SCANNED, link)!;
    expect(list.codes.map((code) => code.issuer)).toEqual(["GitHub"]);
    list = addScanned(list, link)!;
    expect(list.codes).toHaveLength(1);
    list = addScanned(
      list,
      "otpauth://totp/Example:me?secret=JBSWY3DPEHPK3PXP",
    )!;
    expect(list.codes.map((code) => code.account)).toEqual(["kaarel", "me"]);
    expect(addScanned(list, "https://example.com")).toBeNull();
    expect(addScanned(list, "otpauth-migration://offline?data=%")).toBeNull();
    expect(singleCode(link)).toEqual({ otp: list.codes[0]!.otp });
    expect(singleCode("https://example.com")).toHaveProperty("error");
  });
});
