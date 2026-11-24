import { describe, expect, test } from "vitest";
import { defaultTitle } from "~/features/merge-requests/merge-requests";

describe("defaultTitle", () => {
  test("a one-commit branch uses the commit subject", () => {
    expect(defaultTitle("feature/x", ["Add b"])).toBe("Add b");
  });

  test("otherwise the branch name in words, without its prefix", () => {
    expect(defaultTitle("feature/discount-codes", ["a", "b"])).toBe(
      "Discount codes",
    );
    expect(defaultTitle("fix_login", [])).toBe("Fix login");
  });
});
