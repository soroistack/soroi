import { describe, expect, test } from "vitest";
import { safeNextPath, signupProblem } from "~/features/accounts/accounts";

describe("safeNextPath", () => {
  test("keeps same-site paths", () => {
    expect(safeNextPath("/sites/1")).toBe("/sites/1");
  });

  test("drops other sites", () => {
    expect(safeNextPath("//evil.test")).toBe("/");
    expect(safeNextPath("https://evil.test")).toBe("/");
    expect(safeNextPath("/\\evil.test")).toBe("/");
    expect(safeNextPath(undefined)).toBe("/");
  });
});

describe("signupProblem", () => {
  test("accepts a valid email and a long password", () => {
    expect(
      signupProblem({ email: "a@b.ee", password: "long-enough-1" }),
    ).toBeNull();
  });

  test("refuses a bad email or a short password", () => {
    expect(signupProblem({ email: "nope", password: "long-enough-1" })).toBe(
      "Enter a valid email",
    );
    expect(signupProblem({ email: "a@b.ee", password: "short" })).toMatch(
      /at least/,
    );
  });
});
