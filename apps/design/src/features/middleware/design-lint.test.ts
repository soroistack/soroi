import { describe, expect, it } from "vitest";
import { documentFrom } from "~/features/design/document-fixture";
import { contrastRatio, lintDesign } from "~/features/middleware/design-lint";

function rules(findings: ReturnType<typeof lintDesign>) {
  return findings
    .map((finding) => `${finding.severity}:${finding.rule}`)
    .sort();
}

describe("lintDesign", () => {
  it("stops AI-default fonts, emojis, placeholder data, filler copy and dashes", () => {
    const { doc } = documentFrom([
      { type: "text", content: "Hi", fontFamily: "Inter" },
      { type: "text", content: "Fresh bread 🍞" },
      { type: "text", content: "Ordered by John Doe" },
      { type: "text", content: "Elevate your breakfast" },
      { type: "text", content: "Open 8 — 18" },
    ]);
    expect(rules(lintDesign(doc))).toEqual([
      "error:banned-font",
      "error:dash",
      "error:emoji",
      "error:filler-copy",
      "error:placeholder-data",
    ]);
  });

  it("warns about raw colors once the project has tokens, and about low contrast", () => {
    const { doc } = documentFrom(
      [
        {
          type: "frame",
          name: "Card",
          width: 200,
          height: 80,
          fill: "$paper",
          children: [{ type: "text", content: "Rye loaf", color: "#d8d2c8" }],
        },
      ],
      [{ kind: "color", name: "paper", value: "#f6f1e9" }],
    );
    expect(rules(lintDesign(doc))).toEqual([
      "warning:contrast",
      "warning:raw-color",
    ]);
  });

  it("flags unknown tokens as errors", () => {
    const { doc } = documentFrom([{ type: "rect", fill: "$brand" }]);
    expect(rules(lintDesign(doc))).toEqual(["error:unknown-token"]);
  });

  it("warns about a row of three equal cards", () => {
    const card = { type: "frame" as const, width: 120, height: 160 };
    const { doc } = documentFrom([
      {
        type: "frame",
        name: "Features",
        width: 400,
        height: 200,
        layout: {
          mode: "row",
          gap: 8,
          padding: [0, 0, 0, 0],
          align: "start",
          justify: "start",
          wrap: false,
        },
        children: [card, card, card],
      },
    ]);
    expect(rules(lintDesign(doc))).toEqual(["warning:three-cards"]);
  });

  it("only checks the given layers, plus project-wide rules", () => {
    const { doc, ids } = documentFrom([
      { type: "text", content: "Hi", fontFamily: "Inter" },
      { type: "text", content: "Rye", fontFamily: "Fraunces" },
    ]);
    expect(rules(lintDesign(doc, new Set([ids[1]!])))).toEqual([]);
  });
});

describe("contrastRatio", () => {
  it("matches the WCAG formula", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 0);
    expect(contrastRatio("#777777", "#ffffff")).toBeCloseTo(4.48, 1);
  });
});
