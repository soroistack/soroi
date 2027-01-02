import { describe, expect, test } from "vitest";
import { safeNextPath, validUsername } from "~/features/accounts/accounts";

describe("validUsername", () => {
  test("takes the Go server's slugs and refuses route names", () => {
    expect(validUsername("alice")).toBe(true);
    expect(validUsername("a")).toBe(true);
    expect(validUsername("mari-k2")).toBe(true);
    expect(validUsername("-alice")).toBe(false);
    expect(validUsername("Alice")).toBe(false);
    expect(validUsername("a".repeat(40))).toBe(false);
    expect(validUsername("settings")).toBe(false);
    expect(validUsername("internal")).toBe(false);
  });
});

describe("safeNextPath", () => {
  test("keeps same-site paths only", () => {
    expect(safeNextPath("/settings/tokens")).toBe("/settings/tokens");
    expect(safeNextPath(undefined)).toBe("/");
    expect(safeNextPath("https://evil.test/")).toBe("/");
    expect(safeNextPath("//evil.test/")).toBe("/");
    expect(safeNextPath("/\\evil.test")).toBe("/");
    expect(safeNextPath("/\t/evil.test")).toBe("/");
    expect(safeNextPath("/\n/evil.test")).toBe("/");
  });
});
