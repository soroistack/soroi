import { describe, expect, it } from "vitest";
import { normalizeCopy } from "~/features/copies/copy";
import { contrast } from "~/features/designs/contrast";
import { normalizeSpec } from "~/features/designs/spec";

const base = {
  name: "Test",
  layout: "stack" as const,
  font: "fraunces" as const,
  align: "left" as const,
  size: "l" as const,
  uppercase: false,
  decor: "none" as const,
  background: "#ffffff",
  background2: null,
  ink: "#111111",
  accent: "#e8462e",
  accentInk: "#ffffff",
};

describe("normalizeSpec", () => {
  it("keeps a valid spec", () => {
    expect(normalizeSpec(base)).toEqual(base);
  });

  it("replaces unreadable text colors", () => {
    const spec = normalizeSpec({
      ...base,
      ink: "#fafafa",
      accent: "#ffd23f",
      accentInk: "#ffe680",
    });
    expect(contrast(spec.ink, spec.background)).toBeGreaterThanOrEqual(3);
    expect(contrast(spec.accentInk, spec.accent)).toBeGreaterThanOrEqual(3);
  });

  it("keeps the ink readable on both gradient colors", () => {
    const spec = normalizeSpec({
      ...base,
      background: "#ffffff",
      background2: "#d8e8ff",
      ink: "#ffffff",
    });
    expect(spec.background2).toBe("#d8e8ff");
    expect(
      Math.min(contrast(spec.ink, "#ffffff"), contrast(spec.ink, "#d8e8ff")),
    ).toBeGreaterThanOrEqual(3);
  });

  it("drops a gradient that no text color reads on", () => {
    const spec = normalizeSpec({
      ...base,
      background: "#ffffff",
      background2: "#000000",
      ink: "#111111",
    });
    expect(spec.background2).toBeNull();
    expect(contrast(spec.ink, spec.background)).toBeGreaterThanOrEqual(3);
  });

  it("repairs bad and short colors", () => {
    const spec = normalizeSpec({
      ...base,
      background: "red",
      accent: "#F0A",
      background2: "#ffffff",
    });
    expect(spec.background).toBe("#101418");
    expect(spec.accent).toBe("#ff00aa");
    expect(spec.background2).toBe("#ffffff");
  });

  it("drops a gradient to the same color", () => {
    expect(
      normalizeSpec({ ...base, background2: "#FFFFFF" }).background2,
    ).toBeNull();
  });
});

describe("normalizeCopy", () => {
  it("cuts long text at a word", () => {
    const copy = normalizeCopy({
      headline:
        "This headline is far too long for the smallest banner that Google shows, really",
      body: "",
      cta: "Start your free trial today and get paid on time every month",
    });
    expect(copy.headline.length).toBeLessThanOrEqual(60);
    expect(copy.headline.endsWith(" ")).toBe(false);
    expect(copy.cta).toBe("Start your free trial today and get paid on time");
  });

  it("fills an empty headline and button", () => {
    expect(normalizeCopy({ headline: " ", body: "", cta: "" })).toEqual({
      headline: "Your headline",
      body: "",
      cta: "Learn more",
      kicker: "",
      points: [],
    });
  });
});
