import { describe, expect, it } from "vitest";
import { normalizeHref } from "~/features/editor/link-href";

describe("normalizeHref", () => {
  it("keeps links that have a scheme", () => {
    expect(normalizeHref("https://figma.com/design/x")).toBe(
      "https://figma.com/design/x",
    );
    expect(normalizeHref("mailto:a@b.ee")).toBe("mailto:a@b.ee");
  });

  it("adds https to bare domains", () => {
    expect(normalizeHref("  www.figma.com/design/x?node-id=1 ")).toBe(
      "https://www.figma.com/design/x?node-id=1",
    );
  });

  it("turns an e-mail address into a mailto link", () => {
    expect(normalizeHref("ann@example.com")).toBe("mailto:ann@example.com");
  });

  it("keeps paths and anchors", () => {
    expect(normalizeHref("/issues/WEB-12")).toBe("/issues/WEB-12");
    expect(normalizeHref("#top")).toBe("#top");
  });

  it("gives an empty string for empty input", () => {
    expect(normalizeHref("   ")).toBe("");
  });
});
