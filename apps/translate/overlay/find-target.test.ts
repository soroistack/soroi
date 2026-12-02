import { describe, expect, it } from "vitest";

import { readFindHash } from "./find-target";

describe("readFindHash", () => {
  it("reads the key from a Soroi Translate link", () => {
    expect(readFindHash("#copydeck-key=checkout.pay_button")).toBe(
      "checkout.pay_button",
    );
    expect(readFindHash("#copydeck-key=a%20b")).toBe("a b");
  });

  it("ignores other hashes", () => {
    expect(readFindHash("")).toBe(null);
    expect(readFindHash("#top")).toBe(null);
    expect(readFindHash("#copydeck-key=")).toBe(null);
    expect(readFindHash("#copydeck-key=%E0%A4%A")).toBe(null);
  });
});
