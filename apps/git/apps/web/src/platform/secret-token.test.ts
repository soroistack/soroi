import { describe, expect, test } from "vitest";
import { hashSecret, newSecret, sameSecret } from "~/platform/secret-token";

describe("newSecret", () => {
  test("has the prefix and 32 lower-case base32 characters, like the Go tokens", () => {
    const token = newSecret("pgt_");
    expect(token).toMatch(/^pgt_[a-z2-7]{32}$/);
    expect(newSecret("pgt_")).not.toBe(token);
  });

  test("stores a SHA-256 hex hash, never the token", () => {
    expect(hashSecret("pgt_x")).toMatch(/^[0-9a-f]{64}$/);
    expect(hashSecret("pgt_x")).not.toContain("pgt_x");
  });

  test("compares secrets of any length", () => {
    expect(sameSecret("abc", "abc")).toBe(true);
    expect(sameSecret("abc", "abd")).toBe(false);
    expect(sameSecret("abc", "abcd")).toBe(false);
  });
});
