import { describe, expect, it } from "vitest";
import {
  compareDebVersions,
  upstreamOf,
} from "~/features/patching/deb-version";

describe("compareDebVersions", () => {
  it.each([
    ["3.0.13-0ubuntu3.4", "3.0.13-0ubuntu3.10", -1],
    ["3.0.13-0ubuntu3.5", "3.0.13-0ubuntu3.5", 0],
    ["1:1.0", "2.0", 1],
    ["1.0~rc1", "1.0", -1],
    ["1.0", "1.0a", -1],
    ["6.8.0-49.49", "6.8.0-48.48", 1],
    ["5:29.1.2-1~ubuntu.24.04~noble", "5:29.1.10-1~ubuntu.24.04~noble", -1],
    ["2.10.2", "2.9.1", 1],
  ])("%s vs %s", (a, b, expected) => {
    expect(compareDebVersions(a, b)).toBe(expected);
    expect(compareDebVersions(b, a)).toBe(-expected || 0);
  });

  it("finds the upstream release", () => {
    expect(upstreamOf("5:29.1.2-1~ubuntu.24.04~noble")).toBe("29.1.2");
    expect(upstreamOf("2.10.2")).toBe("2.10.2");
  });
});
