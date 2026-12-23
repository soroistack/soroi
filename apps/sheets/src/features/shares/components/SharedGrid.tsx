import type { Value } from "~/features/formulas/values";
import type { Shown } from "~/features/grid/geometry";
import type { CellFormat } from "~/features/workbooks/format";
import { useMemo, useState } from "react";
import { cellKey, colName, keyCol, keyRow } from "~/features/formulas/address";
import { GridRow } from "~/features/grid/components/GridRow";
import {
  colEdges,
  HEAD_H,
  HEAD_W,
  ROW_H,
  shownOf,
} from "~/features/grid/geometry";

const OVERSCAN = 12;

type SharedCell = { row: number; col: number; input: string } & CellFormat;

// The read-only grid of a shared sheet: the same rows as the editor, without selection or editing.
export function SharedGrid({
  cells,
  colWidths,
  values,
}: {
  cells: SharedCell[];
  colWidths: Record<string, number>;
  values: Map<number, Value>;
}) {
  const [view, setView] = useState({ top: 0, height: 800 });

  const lines = useMemo(() => {
    const out = new Map<number, Map<number, Shown>>();
    for (const cell of cells) {
      const key = cellKey(cell.row, cell.col);
      let line = out.get(cell.row);
      if (!line) out.set(cell.row, (line = new Map()));
      line.set(cell.col, shownOf(values.get(key) ?? null, cell));
    }
    return out;
  }, [cells, values]);

  const { rowCount, colCount } = useMemo(() => {
    let row = 29;
    let col = 7;
    for (const key of values.keys()) {
      row = Math.max(row, keyRow(key) + 1);
      col = Math.max(col, keyCol(key) + 1);
    }
    for (const cell of cells) {
      row = Math.max(row, cell.row + 1);
      col = Math.max(col, cell.col + 1);
    }
    return { rowCount: row + 1, colCount: col + 1 };
  }, [cells, values]);
  const edges = useMemo(
    () => colEdges(colWidths, colCount),
    [colWidths, colCount],
  );
  const first = Math.max(0, Math.floor(view.top / ROW_H) - OVERSCAN);
  const last = Math.min(
    rowCount - 1,
    Math.ceil((view.top + view.height) / ROW_H) + OVERSCAN,
  );

  const rows = [];
  for (let row = first; row <= last; row++)
    rows.push(
      <GridRow
        key={row}
        row={row}
        edges={edges}
        line={lines.get(row)}
        picked={false}
      />,
    );

  return (
    <div
      onScroll={(event) =>
        setView({
          top: event.currentTarget.scrollTop,
          height: event.currentTarget.clientHeight,
        })
      }
      className="bg-surface relative min-h-0 flex-1 overflow-auto"
    >
      <div
        className="relative"
        style={{
          width: HEAD_W + edges[colCount]!,
          height: HEAD_H + rowCount * ROW_H,
        }}
      >
        <div
          className="sticky top-0 z-30 flex h-7"
          style={{ width: HEAD_W + edges[colCount]! }}
        >
          <div className="border-line bg-cell-head sticky left-0 z-40 h-7 w-12 shrink-0 border-r border-b" />
          {Array.from({ length: colCount }, (_, col) => (
            <div
              key={col}
              style={{ width: edges[col + 1]! - edges[col]! }}
              className="border-line bg-cell-head text-fg-subtle flex h-7 shrink-0 items-center justify-center border-r border-b text-xs"
            >
              {colName(col)}
            </div>
          ))}
        </div>
        {rows}
      </div>
    </div>
  );
}
