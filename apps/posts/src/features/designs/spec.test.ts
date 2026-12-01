import { describe, expect, it } from "vitest";
import { normalizeCopy } from "~/features/copies/copy";
import { textFor, withBoundText } from "~/features/designs/bind";
import {
  autoFit,
  framesFor,
  resetSize,
  sizeState,
  withFrames,
} from "~/features/designs/layout";
import {
  distribute,
  neighborGaps,
  snapMove,
  withGap,
} from "~/features/designs/snap";
import { normalizeSpec } from "~/features/designs/spec";

const spec = normalizeSpec({
  name: "Test",
  base: "instagram-portrait",
  background: "#FFFFFF",
  nodes: [
    {
      type: "shape",
      id: "bg",
      x: 0,
      y: 0,
      w: 1080,
      h: 1350,
      fit: true,
      fill: "$surface",
    },
    {
      type: "text",
      id: "head",
      x: 100,
      y: 200,
      w: 880,
      h: 160,
      size: 120,
      bind: "headline",
      text: "Fallback",
    },
    {
      type: "text",
      id: "head",
      x: 100,
      y: 900,
      w: 880,
      h: 60,
      size: 40,
      text: "Second with the same id",
    },
  ],
  sizes: { "instagram-story": { gone: { x: 0, y: 0, w: 10, h: 10 } } },
});

describe("normalizeSpec", () => {
  it("fills defaults, lowercases colors and makes ids unique", () => {
    expect(spec.background).toBe("#ffffff");
    expect(spec.nodes).toHaveLength(3);
    expect(new Set(spec.nodes.map((node) => node.id)).size).toBe(3);
    const head = spec.nodes[1]!;
    expect(head.type === "text" && head.font).toBe("$body");
  });

  it("drops frames of elements that do not exist", () => {
    expect(spec.sizes["instagram-story"]).toBeUndefined();
  });

  it("keeps elements near the canvas", () => {
    const far = normalizeSpec({
      nodes: [{ type: "shape", x: 99999, y: -99999, w: 10, h: 10 }],
    });
    expect(far.nodes[0]!.x).toBeLessThanOrEqual(2700);
    expect(far.nodes[0]!.y).toBeGreaterThanOrEqual(-1350);
  });
});

describe("sizes", () => {
  it("fits the main composition into another size and covers it with fit shapes", () => {
    const square = { id: "instagram-square", width: 1080, height: 1080 };
    const frames = framesFor(spec, square);
    expect(frames.bg).toMatchObject({ x: 0, y: 0, w: 1080, h: 1080 });
    const head = autoFit(spec.nodes[1]!, { width: 1080, height: 1350 }, square);
    expect(head.size).toBeCloseTo(96);
    expect(frames.head).toEqual(head);
    expect(sizeState(spec, "instagram-square")).toBe("auto");
    expect(sizeState(spec, "instagram-portrait")).toBe("main");
  });

  it("keeps an adjusted size apart from later main edits", () => {
    const story = { id: "instagram-story", width: 1080, height: 1920 };
    const adjusted = withFrames(spec, "instagram-story", {
      head: { x: 50, y: 300, w: 900, h: 200, size: 100 },
    });
    expect(sizeState(adjusted, "instagram-story")).toBe("adjusted");
    const moved = withFrames(adjusted, "instagram-portrait", {
      head: { x: 10, y: 10, w: 880, h: 160, size: 120 },
    });
    expect(moved.nodes[1]!.x).toBe(10);
    expect(framesFor(moved, story).head).toMatchObject({ x: 50, y: 300 });
    expect(
      sizeState(resetSize(moved, "instagram-story"), "instagram-story"),
    ).toBe("auto");
  });
});

describe("snapping", () => {
  const canvas = { w: 1000, h: 1000 };
  const others = [
    { x: 100, y: 100, w: 300, h: 100 },
    { x: 100, y: 260, w: 300, h: 100 },
  ];

  it("snaps an edge to another element and the center to the canvas", () => {
    const result = snapMove(
      { x: 104, y: 600, w: 300, h: 100 },
      others,
      canvas,
      8,
    );
    expect(result.dx).toBe(-4);
    expect(
      result.guides.some((guide) => guide.axis === "x" && guide.pos === 100),
    ).toBe(true);
    const centered = snapMove(
      { x: 446, y: 446, w: 100, h: 100 },
      [],
      canvas,
      8,
    );
    expect([centered.dx, centered.dy]).toEqual([4, 4]);
  });

  it("snaps to a gap that already exists", () => {
    // The gap between the two others is 60. Dropping a third 63 below them snaps to 60.
    const result = snapMove(
      { x: 100, y: 423, w: 300, h: 50 },
      others,
      canvas,
      4,
    );
    expect(result.dy).toBe(-3);
    expect(result.gaps.find((gap) => gap.side === "top")?.value).toBe(60);
  });

  it("measures gaps to neighbors and edges, and sets one exactly", () => {
    const rect = { x: 100, y: 400, w: 300, h: 100 };
    const gaps = neighborGaps(rect, others, canvas);
    const top = gaps.find((gap) => gap.side === "top")!;
    expect(top.value).toBe(40);
    expect(gaps.find((gap) => gap.side === "left")!.value).toBe(100);
    expect(withGap(rect, top, 60).y).toBe(420);
  });

  it("spreads three elements evenly", () => {
    const spread = distribute(
      [
        { x: 0, y: 0, w: 10, h: 100 },
        { x: 0, y: 130, w: 10, h: 100 },
        { x: 0, y: 400, w: 10, h: 100 },
      ],
      "y",
    );
    expect(spread[1]!.y).toBe(200);
  });
});

describe("binds", () => {
  it("shows the copy field and falls back to the element text", () => {
    const head = spec.nodes[1]!;
    if (head.type !== "text") throw new Error("text expected");
    const copy = normalizeCopy({
      headline: "From the copy",
      body: "",
      cta: "Go",
    });
    expect(textFor(head, copy, "", null)).toBe("From the copy");
    expect(textFor(head, null, "", null)).toBe("Fallback");
    const edited = withBoundText(copy, "point2Text", "Second point");
    expect(edited.points).toEqual([{ title: "", text: "Second point" }]);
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
