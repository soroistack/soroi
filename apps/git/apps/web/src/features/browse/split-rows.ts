import type { DiffLine } from "~/features/browse/browse";

export interface SplitRow {
  left?: DiffLine;
  right?: DiffLine;
}

// splitRows pairs a hunk's lines for the side by side view. Removed lines go left, added lines go right,
// in the order they appear, and a context line shows on both sides.
export function splitRows(lines: DiffLine[]): SplitRow[] {
  const rows: SplitRow[] = [];
  let removed: DiffLine[] = [];
  let added: DiffLine[] = [];
  const flush = () => {
    for (let i = 0; i < Math.max(removed.length, added.length); i++)
      rows.push({ left: removed[i], right: added[i] });
    removed = [];
    added = [];
  };
  for (const l of lines) {
    if (l.k === "-") removed.push(l);
    else if (l.k === "+") added.push(l);
    else {
      flush();
      rows.push({ left: l, right: l });
    }
  }
  flush();
  return rows;
}
