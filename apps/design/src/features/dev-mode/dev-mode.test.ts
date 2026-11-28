import { describe, expect, it } from "vitest";
import { documentFrom } from "~/features/design/document-fixture";
import { measureLines, snapRect } from "~/features/dev-mode/measure";
import { colorSpecs, contrastLevel } from "~/features/dev-mode/specs";
import { contrastPairs, spacingScale } from "~/features/overview/overview";

const tokens = [
  { kind: "color" as const, name: "paper", value: "#f6f1e9" },
  { kind: "color" as const, name: "rye", value: "#8a4b2a" },
];

describe("colorSpecs", () => {
  it("gives the token, hex, class and contrast for a text layer", () => {
    const { doc } = documentFrom(
      [
        {
          type: "frame",
          name: "Card",
          fill: "$paper",
          children: [
            {
              type: "text",
              name: "Price",
              content: "6.40 €",
              color: "$rye",
              fontSize: 16,
            },
          ],
        },
      ],
      tokens,
    );
    const text = doc.nodes.find((node) => node.name === "Price")!;
    const [spec] = colorSpecs(doc, text);
    expect(spec).toMatchObject({
      role: "Text",
      hex: "#8a4b2a",
      token: "rye",
      className: "text-rye",
    });
    expect(spec!.contrast).toMatchObject({
      level: "AA",
      against: { token: "paper", layer: "Card" },
    });
  });

  it("marks raw colors with an arbitrary class", () => {
    const { doc, ids } = documentFrom([{ type: "rect", fill: "#123456" }]);
    expect(
      colorSpecs(
        doc,
        doc.nodes.find((node) => node.id === ids[0])!,
      )[0],
    ).toMatchObject({ token: null, className: "bg-[#123456]" });
  });
});

describe("contrastLevel", () => {
  it("follows WCAG levels for body and large text", () => {
    expect(contrastLevel(7.2, false)).toBe("AAA");
    expect(contrastLevel(4.6, false)).toBe("AA");
    expect(contrastLevel(3.4, false)).toBe("Fails");
    expect(contrastLevel(3.4, true)).toBe("AA large");
  });
});

describe("measureLines", () => {
  it("measures the gap between two boxes side by side", () => {
    const lines = measureLines(
      { x: 0, y: 0, width: 100, height: 40 },
      { x: 124, y: 10, width: 50, height: 40 },
    );
    expect(lines).toEqual([{ x1: 100, y1: 25, x2: 124, y2: 25, label: "24" }]);
  });

  it("measures inside distances when one box holds the other", () => {
    const labels = measureLines(
      { x: 20, y: 16, width: 60, height: 20 },
      { x: 0, y: 0, width: 100, height: 60 },
    ).map((line) => line.label);
    expect(labels).toEqual(["20", "20", "16", "24"]);
  });
});

describe("snapRect", () => {
  it("snaps to a nearby edge and returns a guide", () => {
    const snap = snapRect(
      { x: 103, y: 200, width: 50, height: 50 },
      [{ x: 100, y: 0, width: 80, height: 80 }],
      6,
    );
    expect(snap.dx).toBe(-3);
    expect(snap.guides[0]).toMatchObject({ x1: 100, x2: 100 });
  });

  it("does not snap beyond the threshold", () => {
    expect(
      snapRect(
        { x: 120, y: 200, width: 50, height: 50 },
        [{ x: 0, y: 0, width: 80, height: 80 }],
        6,
      ),
    ).toEqual({ dx: 0, dy: 0, guides: [] });
  });
});

describe("overview checks", () => {
  it("lists contrast pairs worst first and flags off-grid spacing", () => {
    const { doc } = documentFrom(
      [
        {
          type: "frame",
          fill: "$paper",
          layout: {
            mode: "column",
            gap: 10,
            padding: [16, 16, 16, 16],
            align: "start",
            justify: "start",
            wrap: false,
          },
          children: [
            { type: "text", content: "Rye", color: "$rye" },
            { type: "text", content: "Faint note", color: "#d8d2c8" },
          ],
        },
      ],
      tokens,
    );
    const pairs = contrastPairs(doc);
    expect(pairs.map((pair) => pair.level)).toEqual(["Fails", "AA"]);
    expect(spacingScale(doc)).toEqual([
      expect.objectContaining({ value: 10, onGrid: false }),
      expect.objectContaining({ value: 16, uses: 4, onGrid: true }),
    ]);
  });
});
