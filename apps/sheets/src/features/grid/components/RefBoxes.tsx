import type { Picked } from "~/features/grid/selection";
import { tokenize } from "~/features/formulas/tokens";
import { HEAD_H, HEAD_W, ROW_H } from "~/features/grid/geometry";
import { livePick } from "~/features/grid/selection";

// Tailwind needs the full class names in the source.
const COLORS = [
  "border-ref-1 bg-ref-1/10",
  "border-ref-2 bg-ref-2/10",
  "border-ref-3 bg-ref-3/10",
  "border-ref-4 bg-ref-4/10",
  "border-ref-5 bg-ref-5/10",
];

/** A colored box on every cell or range that the formula being typed points at on this tab. */
export function RefBoxes({
  text,
  picked,
  tabName,
  edges,
  rowCount,
  colCount,
}: {
  text: string;
  picked: Picked | undefined;
  tabName: string;
  edges: number[];
  rowCount: number;
  colCount: number;
}) {
  if (!text.startsWith("=")) return null;
  let tokens: ReturnType<typeof tokenize>;
  try {
    tokens = tokenize(text.slice(1));
  } catch {
    // Half-typed text, like an open quote. The boxes come back with the next key.
    return null;
  }
  const pick = livePick(text, picked);
  const boxes = [];
  let index = 0;
  for (const token of tokens) {
    if (token.kind !== "ref") continue;
    const color = COLORS[index++ % COLORS.length]!;
    if (
      token.sheet !== null &&
      token.sheet.toLowerCase() !== tabName.toLowerCase()
    )
      continue;
    const end = token.end ?? token.start;
    const top = Math.min(token.start.row ?? 0, end.row ?? rowCount - 1);
    const bottom = Math.min(
      Math.max(token.start.row ?? 0, end.row ?? rowCount - 1),
      rowCount - 1,
    );
    const left = Math.min(token.start.col, end.col);
    const right = Math.min(Math.max(token.start.col, end.col), colCount - 1);
    if (top >= rowCount || left >= colCount) continue;
    const live = pick !== null && pick.at === token.from + 1;
    boxes.push(
      <div
        key={token.from}
        aria-hidden
        className={`pointer-events-none absolute z-10 ${color} ${live ? "border-2 border-dashed" : "border-2"}`}
        style={{
          top: HEAD_H + top * ROW_H - 1,
          left: HEAD_W + edges[left]! - 1,
          width: edges[right + 1]! - edges[left]! + 1,
          height: (bottom - top + 1) * ROW_H + 1,
        }}
      />,
    );
  }
  return <>{boxes}</>;
}
