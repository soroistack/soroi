import { describe, expect, it } from "vitest";
import {
  accountLoginUrl,
  safeRedirectPath,
} from "~/features/accounts/accounts";

describe("accounts", () => {
  it("only redirects to same-site paths", () => {
    expect(safeRedirectPath("/settings?tab=1")).toBe("/settings?tab=1");
    expect(safeRedirectPath(undefined)).toBe("/");
    expect(safeRedirectPath("https://evil.example")).toBe("/");
    expect(safeRedirectPath("//evil.example")).toBe("/");
    expect(safeRedirectPath("/\\evil.example")).toBe("/");
  });

  it("sends the login back to the Deploy page", () => {
    const url = new URL(accountLoginUrl("/servers?tab=1"));
    expect(url.origin).toBe("http://account.soroi.localhost:3075");
    expect(url.pathname).toBe("/login");
    expect(url.searchParams.get("next")).toBe(
      "http://deploy.soroi.localhost:3010/servers?tab=1",
    );
  });
});
