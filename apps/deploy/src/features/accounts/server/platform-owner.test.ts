import { describe, expect, it } from "vitest";
import { isPlatformOwner } from "~/features/accounts/server/service";
import { SUPERADMIN_EMAIL } from "~/features/accounts/server/superadmin";

describe("isPlatformOwner", () => {
  it("accepts the owner's verified email in any case", () => {
    expect(
      isPlatformOwner({
        email: SUPERADMIN_EMAIL.toUpperCase(),
        emailVerified: true,
      }),
    ).toBe(true);
  });

  it("refuses the owner's email while it is unverified", () => {
    expect(
      isPlatformOwner({ email: SUPERADMIN_EMAIL, emailVerified: false }),
    ).toBe(false);
  });

  it("refuses everyone else", () => {
    expect(
      isPlatformOwner({ email: "someone@example.com", emailVerified: true }),
    ).toBe(false);
  });
});
