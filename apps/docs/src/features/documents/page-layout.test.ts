import type { LayoutBlock } from "~/features/documents/page-layout";
import { describe, expect, it } from "vitest";
import { layoutPages } from "~/features/documents/page-layout";

const geometry = { contentHeight: 100, stride: 150 };

// Blocks of the given heights, one under the other, with 10 px between them.
function stack(heights: number[], breaks: number[] = []): LayoutBlock[] {
  let y = 0;
  return heights.map((height, i) => {
    const block = { top: y, bottom: y + height, pageBreak: breaks.includes(i) };
    y += height + 10;
    return block;
  });
}

describe("layoutPages", () => {
  it("keeps blocks that fit on one page", () => {
    expect(layoutPages(stack([20, 20, 20]), geometry)).toEqual({
      gaps: [],
      pages: 1,
    });
  });

  it("moves a block that would cross the page end to the next page", () => {
    // The third block would end at 110, past the column end at 100.
    const layout = layoutPages(stack([40, 40, 30, 40]), geometry);
    expect(layout.gaps).toEqual([{ index: 2, height: 150 - 100 }]);
    expect(layout.pages).toBe(2);
  });

  it("starts the block after a page break on a new page", () => {
    const layout = layoutPages(stack([20, 0, 20], [1]), geometry);
    expect(layout.gaps).toEqual([{ index: 2, height: 150 - 40 }]);
    expect(layout.pages).toBe(2);
  });

  it("leaves a block taller than a page at the top of its page", () => {
    const layout = layoutPages(stack([250, 20]), geometry);
    expect(layout.gaps).toEqual([{ index: 1, height: 300 - 260 }]);
    expect(layout.pages).toBe(3);
  });

  it("counts one page for an empty document", () => {
    expect(layoutPages([], geometry).pages).toBe(1);
  });

  it("keeps a heading on the page of the block after it", () => {
    // The heading (index 2) fits, but its paragraph does not, so both move.
    const blocks = stack([40, 30, 10, 30]);
    blocks[2]!.keepWithNext = true;
    const layout = layoutPages(blocks, geometry);
    expect(layout.gaps).toEqual([{ index: 2, height: 150 - 90 }]);
    expect(layout.pages).toBe(2);
  });

  it("lets a heading go apart when it and its block are taller than a page", () => {
    const blocks = stack([40, 10, 95]);
    blocks[1]!.keepWithNext = true;
    expect(layoutPages(blocks, geometry).gaps).toEqual([
      { index: 2, height: 150 - 70 },
    ]);
  });
});
