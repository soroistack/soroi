import { describe, expect, it } from "vitest";

import type { OverlayKey } from "./match-texts";
import {
  createMatcher,
  pickLocale,
  showsCurrentText,
  templatePattern,
} from "./match-texts";

const keys: OverlayKey[] = [
  {
    key: "nav.cart",
    description: "",
    values: { en: "Cart" },
    drafts: { en: "Your bag" },
  },
  { key: "cart.title", description: "", values: { en: "Cart" }, drafts: {} },
  {
    key: "greeting",
    description: "",
    values: { en: "Hello {name}, welcome back" },
    drafts: {},
  },
  { key: "count", description: "", values: { en: "{{count}}" }, drafts: {} },
];

describe("createMatcher", () => {
  const match = createMatcher(keys, "en");

  it("matches exact texts, ignoring extra whitespace", () => {
    expect(match("  Cart \n").sort()).toEqual(["cart.title", "nav.cart"]);
  });

  it("matches draft texts too", () => {
    expect(match("Your bag")).toEqual(["nav.cart"]);
  });

  it("matches texts with placeholders filled in", () => {
    expect(match("Hello Mari, welcome back")).toEqual(["greeting"]);
  });

  it("matches an older text only when no current text matches", () => {
    const withHistory = createMatcher(
      [
        {
          key: "a",
          description: "",
          values: { en: "Add to bag" },
          drafts: {},
          earlier: { en: ["Add to cart", "Cart"] },
        },
        {
          key: "nav.cart",
          description: "",
          values: { en: "Cart" },
          drafts: {},
        },
      ],
      "en",
    );
    expect(withHistory("Add to cart")).toEqual(["a"]);
    expect(withHistory("Cart")).toEqual(["nav.cart"]);
  });

  it("tells an older text from the current one", () => {
    const entry = keys[2] as OverlayKey;
    expect(showsCurrentText("Hello Mari, welcome back", entry, "en")).toBe(
      true,
    );
    expect(showsCurrentText("Hi Mari", entry, "en")).toBe(false);
  });

  it("skips templates with almost no fixed text", () => {
    expect(templatePattern("{{count}}")).toBeNull();
    expect(match("42")).toEqual([]);
  });
});

describe("pickLocale", () => {
  it("falls back from a region code to the language", () => {
    expect(pickLocale("en-GB", ["et", "en"], "et")).toBe("en");
    expect(pickLocale("fr", ["et", "en"], "et")).toBe("et");
    expect(pickLocale(null, ["et", "en"], "et")).toBe("et");
  });
});
