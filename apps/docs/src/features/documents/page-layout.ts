// Splits a flow of blocks into pages, like Word's print layout. Block positions are
// "natural": measured as if there were no page gaps, from the top of the text column.

export type LayoutBlock = {
  top: number;
  bottom: number;
  pageBreak: boolean;
  // Headings stay on the page of the block after them, like "Keep with next" in Word.
  keepWithNext?: boolean;
};

export type PageGeometry = {
  // The height of the text column on one page.
  contentHeight: number;
  // From the top of one page's text column to the top of the next one's.
  stride: number;
};

export type PageLayout = {
  // Space to put before a block, so that it starts on the next page.
  gaps: { index: number; height: number }[];
  pages: number;
};

export function layoutPages(
  blocks: LayoutBlock[],
  { contentHeight, stride }: PageGeometry,
): PageLayout {
  const gaps: PageLayout["gaps"] = [];
  let added = 0;
  // The page of the last page break, when the next block must start after it.
  let breakPage: number | null = null;
  let end = 0;
  for (const [index, block] of blocks.entries()) {
    const top = block.top + added;
    const next = blocks[index + 1];
    // A heading moves with the next block, unless the two together are taller than a page.
    const keepsNext =
      block.keepWithNext &&
      !block.pageBreak &&
      next !== undefined &&
      !next.pageBreak &&
      next.bottom - block.top <= contentHeight;
    const bottom = (keepsNext ? next.bottom : block.bottom) + added;
    const page = Math.floor(top / stride);
    const pageStart = page * stride;
    // A block that starts at the top of a page stays there even when it is too tall.
    const overflows =
      bottom > pageStart + contentHeight + 0.5 && top > pageStart + 0.5;
    const target =
      breakPage !== null
        ? Math.max((breakPage + 1) * stride, pageStart)
        : overflows
          ? (page + 1) * stride
          : top;
    if (target > top) {
      gaps.push({ index, height: Math.round(target - top) });
      added += Math.round(target - top);
    }
    breakPage = block.pageBreak
      ? Math.floor((block.top + added) / stride)
      : null;
    end = block.bottom + added;
  }
  const pages =
    blocks.length === 0
      ? 1
      : Math.floor(Math.max(0, end - 1) / stride) +
        1 +
        (breakPage !== null ? 1 : 0);
  return { gaps, pages };
}
