import { describe, expect, it } from "vitest";
import { parseTotp, secondsLeft, totpCode } from "~/features/totp/totp";

// RFC 6238 appendix B, SHA1 seed "12345678901234567890" (base32 GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ).
describe("totp", () => {
  const seed = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
  it("matches the RFC vectors", () => {
    const totp = parseTotp(`otpauth://totp/x?secret=${seed}&digits=8`)!;
    expect(totpCode(totp, 59_000)).toBe("94287082");
    expect(totpCode(totp, 1111111109_000)).toBe("07081804");
    expect(totpCode(totp, 20000000000_000)).toBe("65353130");
  });
  it("reads a bare secret", () => {
    const totp = parseTotp(seed.toLowerCase())!;
    expect(totpCode(totp, 59_000)).toBe("287082");
    expect(secondsLeft(totp, 59_000)).toBe(1);
    expect(parseTotp("not base32 !")).toBeNull();
  });
});
