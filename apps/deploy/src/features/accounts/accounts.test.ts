import { describe, expect, it } from "vitest";
import {
  PASSWORD_MIN_LENGTH,
  safeRedirectPath,
  signUpSchema,
} from "~/features/accounts/accounts";
import { authOptions } from "~/features/accounts/server/auth-config";

describe("accounts", () => {
  it("keeps the form and better-auth password lengths equal", () => {
    expect(PASSWORD_MIN_LENGTH).toBe(
      authOptions.emailAndPassword.minPasswordLength,
    );
  });

  it("rejects short passwords at sign-up", () => {
    const result = signUpSchema.safeParse({
      name: "Ada",
      email: "ada@example.com",
      password: "short",
    });
    expect(result.success).toBe(false);
  });

  it("only redirects to same-site paths", () => {
    expect(safeRedirectPath("/settings?tab=1")).toBe("/settings?tab=1");
    expect(safeRedirectPath(undefined)).toBe("/");
    expect(safeRedirectPath("https://evil.example")).toBe("/");
    expect(safeRedirectPath("//evil.example")).toBe("/");
    expect(safeRedirectPath("/\\evil.example")).toBe("/");
  });
});
