import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

// The promise on the landing page: one tag under 2 KB.
test("the tracking script stays under 2 KB", () => {
  const script = readFileSync("public/script.js");
  expect(script.byteLength).toBeLessThan(2048);
});
