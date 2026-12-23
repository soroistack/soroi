import { describe, expect, it } from "vitest";

import { normalizeSearch } from "./normalize";

describe("normalizeSearch", () => {
  it("drops diacritics and shortens street words", () => {
    expect(normalizeSearch("Pärnu maantee 10, Tallinn")).toBe(
      "parnu mnt 10 tallinn",
    );
    expect(normalizeSearch("Õismäe tee")).toBe("oismae tee");
    expect(normalizeSearch("Raekoja  väljak")).toBe("raekoja vk");
  });
});
