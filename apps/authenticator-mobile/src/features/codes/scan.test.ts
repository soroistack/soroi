import { describe, expect, it } from "vitest";
import { codesFrom } from "~/features/codes/scan";

describe("codesFrom", () => {
  it("reads links and bare keys", () => {
    expect(
      codesFrom("otpauth://totp/GitHub:kaarel?secret=JBSWY3DPEHPK3PXP")
        ?.codes[0]?.issuer,
    ).toBe("GitHub");
    expect(
      codesFrom("jbsw y3dp ehpk 3pxp", { issuer: "Example", account: "me" })
        ?.codes[0]?.account,
    ).toBe("me");
    expect(codesFrom("hello")).toBeNull();
    expect(codesFrom("otpauth-migration://offline?data=%%%")).toBeNull();
  });
});
