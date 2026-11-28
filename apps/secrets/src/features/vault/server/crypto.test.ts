import { describe, expect, test } from "vitest";
import {
  newKey,
  open,
  seal,
  unwrapKey,
  wrapKey,
} from "~/features/vault/server/crypto";

describe("seal and open", () => {
  test("round-trips unicode text", () => {
    const key = newKey();
    const sealed = seal(key, "pässword ✓", "secret:1");
    expect(sealed.startsWith("v1.")).toBe(true);
    expect(open(key, sealed, "secret:1")).toBe("pässword ✓");
  });

  test("the same text seals to a new value each time", () => {
    const key = newKey();
    expect(seal(key, "x", "c")).not.toBe(seal(key, "x", "c"));
  });

  test("a value moved to another row does not open", () => {
    const key = newKey();
    const sealed = seal(key, "token", "secret:1");
    expect(() => open(key, sealed, "secret:2")).toThrow();
  });

  test("a wrong key does not open", () => {
    const sealed = seal(newKey(), "token", "c");
    expect(() => open(newKey(), sealed, "c")).toThrow();
  });

  test("a changed ciphertext does not open", () => {
    const key = newKey();
    const parts = seal(key, "token", "c").split(".");
    parts[3] = Buffer.from("tampered").toString("base64url");
    expect(() => open(key, parts.join("."), "c")).toThrow();
  });
});

test("project keys wrap per project", () => {
  const master = newKey();
  const dataKey = newKey();
  const wrapped = wrapKey(master, dataKey, "p1");
  expect(unwrapKey(master, wrapped, "p1").equals(dataKey)).toBe(true);
  expect(() => unwrapKey(master, wrapped, "p2")).toThrow();
});
