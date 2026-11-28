import { afterEach, describe, expect, it, vi } from "vitest";
import { generateProjectCode } from "~/features/codegen/codegen";
import { applyOpsLocally } from "~/features/design/apply-local";
import { documentFrom } from "~/features/design/document-fixture";
import { childrenOf } from "~/features/design/tree";
import {
  alignOps,
  distributeOps,
  moveLayerOps,
} from "~/features/editor/edit-ops";
import { createViewportMotion } from "~/features/editor/viewport-motion";

const size = (node: { width: number; height: number }) => ({
  width: node.width,
  height: node.height,
});

describe("moveLayerOps", () => {
  const { doc } = documentFrom([
    {
      type: "frame",
      name: "Card",
      children: [
        { type: "rect", name: "A" },
        { type: "rect", name: "B" },
        { type: "frame", name: "Row" },
      ],
    },
  ]);
  const id = (name: string) => doc.nodes.find((node) => node.name === name)!.id;
  const order = (next: typeof doc, parent: string) =>
    childrenOf(next.nodes, id(parent)).map((node) => node.name);

  it("puts a layer above another in the list, which draws it later", () => {
    const next = applyOpsLocally(
      doc,
      moveLayerOps(doc, id("A"), id("B"), "above")!,
    );
    expect(order(next, "Card")).toEqual(["B", "A", "Row"]);
  });

  it("moves a layer inside a frame, on top of its children", () => {
    const next = applyOpsLocally(
      doc,
      moveLayerOps(doc, id("A"), id("Row"), "inside")!,
    );
    expect(order(next, "Card")).toEqual(["B", "Row"]);
    expect(order(next, "Row")).toEqual(["A"]);
  });

  it("refuses to move a frame into itself", () => {
    expect(moveLayerOps(doc, id("Card"), id("Row"), "inside")).toBeNull();
  });
});

describe("alignOps and distributeOps", () => {
  const { doc } = documentFrom([
    {
      type: "frame",
      name: "Board",
      width: 400,
      height: 300,
      children: [
        { type: "rect", name: "A", x: 10, y: 10, width: 40, height: 40 },
        { type: "rect", name: "B", x: 100, y: 50, width: 60, height: 20 },
        { type: "rect", name: "C", x: 300, y: 30, width: 20, height: 20 },
      ],
    },
  ]);
  const ids = doc.nodes
    .filter((node) => node.type === "rect")
    .map((node) => node.id);

  it("aligns several layers to their shared box", () => {
    const next = applyOpsLocally(doc, alignOps(doc, ids, "bottom", size));
    expect(
      next.nodes
        .filter((node) => node.type === "rect")
        .map((node) => node.y + node.height),
    ).toEqual([70, 70, 70]);
  });

  it("aligns one layer to its parent frame", () => {
    const next = applyOpsLocally(doc, alignOps(doc, [ids[0]!], "center", size));
    expect(next.nodes.find((node) => node.id === ids[0])!.x).toBe(180);
  });

  it("spaces layers evenly between the outer two", () => {
    const next = applyOpsLocally(doc, distributeOps(doc, ids, "x", size));
    const [a, b, c] = ids.map((nodeId) =>
      next.nodes.find((node) => node.id === nodeId)!,
    );
    expect(b!.x - (a!.x + a!.width)).toBe(c!.x - (b!.x + b!.width));
  });
});

describe("codegen for icons, images and hidden layers", () => {
  it("imports icons from lucide-react and skips hidden layers", () => {
    const { doc } = documentFrom([
      {
        type: "frame",
        name: "Bar",
        width: 200,
        height: 40,
        layout: {
          mode: "row",
          gap: 8,
          padding: [0, 0, 0, 0],
          align: "center",
          justify: "start",
          wrap: false,
        },
        children: [
          { type: "icon", icon: "shopping-bag", color: "#2b2420" },
          {
            type: "image",
            src: "/api/assets/abc",
            alt: "Rye loaf on a board",
            width: 40,
            height: 40,
          },
          { type: "text", content: "Draft note", hidden: true },
        ],
      },
    ]);
    const screen = generateProjectCode(doc).files.find(
      (file) => file.path === "screens/Bar.tsx",
    )!.content;
    expect(screen).toContain('import { ShoppingBag } from "lucide-react";');
    expect(screen).toContain(
      '<ShoppingBag className="shrink-0 size-6 text-[#2b2420]" />',
    );
    expect(screen).toContain(
      '<img src="/api/assets/abc" alt="Rye loaf on a board" className="shrink-0 w-10 h-10 object-cover" />',
    );
    expect(screen).not.toContain("Draft note");
  });
});

describe("createViewportMotion", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("keeps the point under the cursor in place while it zooms", () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) =>
      frames.push(callback),
    );
    vi.stubGlobal("cancelAnimationFrame", () => {});
    let viewport = { x: 40, y: 20, zoom: 1 };
    const motion = createViewportMotion({
      get: () => viewport,
      set: (next) => (viewport = next),
    });
    const worldX = (300 - viewport.x) / viewport.zoom;
    motion.zoomAt(2, 300, 200);
    for (let step = 0; step < 60 && frames.length > 0; step++)
      frames.shift()!(0);
    expect(viewport.zoom).toBeCloseTo(2, 5);
    expect((300 - viewport.x) / viewport.zoom).toBeCloseTo(worldX, 5);
  });
});
