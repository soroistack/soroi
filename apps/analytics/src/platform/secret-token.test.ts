import { expect, test } from "vitest";
import { hashSecret, newSecret } from "~/platform/secret-token";

test("newSecret is random and carries its prefix", () => {
  const a = newSecret("glc_");
  expect(a).toMatch(/^glc_[\w-]{32}$/);
  expect(newSecret("glc_")).not.toBe(a);
});

test("hashSecret is a stable SHA-256", () => {
  expect(hashSecret("x")).toBe(hashSecret("x"));
  expect(hashSecret("x")).toHaveLength(64);
});
