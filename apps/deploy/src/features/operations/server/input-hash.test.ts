import { describe, expect, it } from "vitest";
import {
  canonicalJson,
  hashInput,
} from "~/features/operations/server/input-hash";

describe("input hashing", () => {
  it("does not depend on key order at any level", () => {
    const a = { name: "web-1", spec: { type: "cx23", location: "fsn1" } };
    const b = { spec: { location: "fsn1", type: "cx23" }, name: "web-1" };
    expect(canonicalJson(a)).toBe(canonicalJson(b));
    expect(hashInput(a)).toBe(hashInput(b));
  });

  it("keeps array order", () => {
    expect(hashInput({ ids: [1, 2] })).not.toBe(hashInput({ ids: [2, 1] }));
  });

  it("changes when any value changes", () => {
    expect(hashInput({ name: "web-1" })).not.toBe(hashInput({ name: "web-2" }));
    expect(hashInput({ size: 1 })).not.toBe(hashInput({ size: "1" }));
  });

  it("ignores undefined keys, as jsonb does", () => {
    expect(hashInput({ a: 1, b: undefined })).toBe(hashInput({ a: 1 }));
  });

  it("matches the input after a JSON round trip", () => {
    const input = { z: [{ y: 1, x: null }], a: "ä", n: 1.5, t: true };
    const roundTripped: unknown = JSON.parse(JSON.stringify(input));
    expect(hashInput(roundTripped)).toBe(hashInput(input));
  });

  it("is a sha256 hex digest", () => {
    expect(hashInput({})).toMatch(/^[0-9a-f]{64}$/);
  });
});
