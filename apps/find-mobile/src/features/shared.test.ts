/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The phone copies the answer types of the Map server's Find API. This test fails when the copy drifts.

const strip = (text: string) =>
  text
    .split("\n")
    .filter((line) => !line.startsWith("//"))
    .join("\n")
    .trim();

describe("copies of the Map server's code", () => {
  it("api/types.ts matches apps/map/src/features/find/find.ts", () => {
    const web = readFileSync(
      new URL("../../../map/src/features/find/find.ts", import.meta.url),
      "utf8",
    );
    const phone = readFileSync(
      new URL("./api/types.ts", import.meta.url),
      "utf8",
    );
    expect(strip(phone)).toBe(strip(web));
  });
});
