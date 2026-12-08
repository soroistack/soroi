import { dictatedText } from "@soroi/ui";
import { describe, expect, it } from "vitest";

describe("dictatedText", () => {
  it("starts a block with a capital letter", () => {
    expect(dictatedText("", "fix the login")).toBe("Fix the login");
  });

  it("adds a space after a word", () => {
    expect(dictatedText("Fix the", "login page")).toBe(" login page");
  });

  it("adds no second space", () => {
    expect(dictatedText("Fix the ", "login")).toBe("login");
  });

  it("capitalizes after a sentence end", () => {
    expect(dictatedText("Done.", "next one")).toBe(" Next one");
    expect(dictatedText("Done? ", "yes")).toBe("Yes");
  });

  it("capitalizes letters with accents", () => {
    expect(dictatedText("", "õhtul helistan")).toBe("Õhtul helistan");
  });
});
