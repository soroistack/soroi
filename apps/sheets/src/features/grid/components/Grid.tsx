import type { MouseEvent, RefObject } from "react";
import type { SheetCommands } from "~/features/grid/components/use-sheet-commands";
import type { WorkbookState } from "~/features/grid/components/use-workbook";
import type { Shown } from "~/features/grid/geometry";
import type { Pos } from "~/features/grid/selection";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  keyCol,
  keyRow,
  MAX_COLS,
  MAX_ROWS,
} from "~/features/formulas/address";
import { CellEditor } from "~/features/grid/components/CellEditor";
import { ColumnHeader } from "~/features/grid/components/ColumnHeader";
import { GridRow } from "~/features/grid/components/GridRow";
import { RefBoxes } from "~/features/grid/components/RefBoxes";
import { SelectionBox } from "~/features/grid/components/SelectionBox";
import {
  colEdges,
  HEAD_H,
  HEAD_W,
  MIN_COL_W,
  ROW_H,
  shownOf,
} from "~/features/grid/geometry";

// Rows drawn above and below the visible ones, so fast scrolling shows no gaps.
const OVERSCAN = 12;

function posFrom(event: MouseEvent): {
  cell?: Pos;
  row?: number;
  col?: number;
} {
  const target = (event.target as HTMLElement).closest<HTMLElement>(
    "[data-c],[data-row-head],[data-col-head]",
  );
  if (!target) return {};
  if (target.dataset.c !== undefined)
    return {
      cell: { row: Number(target.dataset.r), col: Number(target.dataset.c) },
    };
  if (target.dataset.rowHead !== undefined)
    return { row: Number(target.dataset.rowHead) };
  return { col: Number(target.dataset.colHead) };
}

export function Grid({
  wb,
  sheet,
  scrollRef,
}: {
  wb: WorkbookState;
  sheet: SheetCommands;
  scrollRef: RefObject<HTMLDivElement | null>;
}) {
  const [view, setView] = useState({ top: 0, height: 800 });
  const [resize, setResize] = useState<{
    col: number;
    startX: number;
    startW: number;
    width: number;
  } | null>(null);
  const dragging = useRef<"cells" | "rows" | "cols" | "pick" | null>(null);
  const { selection, area, active, edit } = sheet;

  const lines = useMemo(() => {
    const out = new Map<number, Map<number, Shown>>();
    for (const [key, cell] of wb.cells) {
      const row = keyRow(key);
      let line = out.get(row);
      if (!line) out.set(row, (line = new Map()));
      line.set(keyCol(key), shownOf(wb.values.get(key) ?? null, cell.bold));
    }
    return out;
  }, [wb.cells, wb.values]);

  const extent = useMemo(() => {
    let row = 0;
    let col = 0;
    for (const key of wb.cells.keys()) {
      row = Math.max(row, keyRow(key));
      col = Math.max(col, keyCol(key));
    }
    return { row, col };
  }, [wb.cells]);
  const rowCount = Math.min(
    MAX_ROWS,
    Math.max(200, extent.row + 50, selection.focus.row + 50),
  );
  const colCount = Math.min(
    MAX_COLS,
    Math.max(26, extent.col + 5, selection.focus.col + 5),
  );

  const widths = useMemo(
    () =>
      resize
        ? { ...wb.tab.colWidths, [String(resize.col)]: resize.width }
        : wb.tab.colWidths,
    [wb.tab.colWidths, resize],
  );
  const edges = useMemo(() => colEdges(widths, colCount), [widths, colCount]);

  const first = Math.max(0, Math.floor(view.top / ROW_H) - OVERSCAN);
  const last = Math.min(
    rowCount - 1,
    Math.ceil((view.top + view.height) / ROW_H) + OVERSCAN,
  );

  // The window listeners end a drag or a column resize that leaves the grid.
  useEffect(() => {
    function onUp() {
      dragging.current = null;
      if (resize) {
        wb.setColWidth(resize.col, resize.width);
        setResize(null);
      }
    }
    function onMove(event: globalThis.MouseEvent) {
      if (!resize) return;
      setResize({
        ...resize,
        width: Math.max(
          MIN_COL_W,
          resize.startW + event.clientX - resize.startX,
        ),
      });
    }
    window.addEventListener("mouseup", onUp);
    window.addEventListener("mousemove", onMove);
    return () => {
      window.removeEventListener("mouseup", onUp);
      window.removeEventListener("mousemove", onMove);
    };
  }, [resize, wb]);

  // Keyboard moves scroll the focused cell into view, below the sticky headers.
  useEffect(() => {
    const box = scrollRef.current;
    if (!box) return;
    const { row, col } = selection.focus;
    const top = row * ROW_H;
    const bottom = top + ROW_H;
    if (top < box.scrollTop) box.scrollTop = top;
    else if (bottom > box.scrollTop + box.clientHeight - HEAD_H)
      box.scrollTop = bottom - box.clientHeight + HEAD_H;
    const left = edges[col] ?? 0;
    const right = edges[col + 1] ?? left;
    if (left < box.scrollLeft) box.scrollLeft = left;
    else if (right > box.scrollLeft + box.clientWidth - HEAD_W)
      box.scrollLeft = right - box.clientWidth + HEAD_W;
  }, [selection.focus, edges, scrollRef]);

  function onMouseDown(event: MouseEvent) {
    if (event.button !== 0 || (event.target as HTMLElement).closest("input"))
      return;
    const hit = posFrom(event);
    if (hit.cell && edit && sheet.pickRef(hit.cell, event.shiftKey)) {
      event.preventDefault();
      dragging.current = "pick";
      return;
    }
    if (edit) sheet.commit(null);
    if (hit.cell) {
      sheet.select(hit.cell, event.shiftKey);
      dragging.current = "cells";
    } else if (hit.row !== undefined) {
      const right = colCount - 1;
      if (event.shiftKey) sheet.select({ row: hit.row, col: right }, true);
      else
        sheet.setSelection({
          anchor: { row: hit.row, col: 0 },
          focus: { row: hit.row, col: right },
        });
      dragging.current = "rows";
    } else if (hit.col !== undefined) {
      const bottom = rowCount - 1;
      if (event.shiftKey) sheet.select({ row: bottom, col: hit.col }, true);
      else
        sheet.setSelection({
          anchor: { row: 0, col: hit.col },
          focus: { row: bottom, col: hit.col },
        });
      dragging.current = "cols";
    }
  }

  function onMouseOver(event: MouseEvent) {
    if (!dragging.current) return;
    const hit = posFrom(event);
    if (dragging.current === "pick" && hit.cell) sheet.pickRef(hit.cell, true);
    if (dragging.current === "cells" && hit.cell) sheet.select(hit.cell, true);
    if (dragging.current === "rows") {
      const row = hit.row ?? hit.cell?.row;
      if (row !== undefined) sheet.select({ row, col: colCount - 1 }, true);
    }
    if (dragging.current === "cols") {
      const col = hit.col ?? hit.cell?.col;
      if (col !== undefined) sheet.select({ row: rowCount - 1, col }, true);
    }
  }

  const rows = [];
  for (let row = first; row <= last; row++) {
    rows.push(
      <GridRow
        key={row}
        row={row}
        edges={edges}
        line={lines.get(row)}
        picked={row >= area.top && row <= area.bottom}
      />,
    );
  }

  return (
    <div
      ref={scrollRef}
      tabIndex={0}
      role="grid"
      aria-label={`Cells of ${wb.tab.name}`}
      onKeyDown={sheet.onGridKey}
      onCopy={sheet.onCopy}
      onCut={sheet.onCut}
      onPaste={sheet.onPaste}
      onScroll={(event) =>
        setView({
          top: event.currentTarget.scrollTop,
          height: event.currentTarget.clientHeight,
        })
      }
      onMouseDown={onMouseDown}
      onMouseOver={onMouseOver}
      onDoubleClick={(event) => {
        if (posFrom(event).cell) sheet.startEdit("edit");
      }}
      className="bg-surface relative min-h-0 flex-1 overflow-auto outline-none select-none"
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
          <div
            className="border-line bg-cell-head sticky left-0 z-40 h-7 w-12 shrink-0 border-r border-b"
            onMouseDown={(event) => {
              event.stopPropagation();
              sheet.setSelection({
                anchor: { row: 0, col: 0 },
                focus: { row: rowCount - 1, col: colCount - 1 },
              });
            }}
          />
          {Array.from({ length: colCount }, (_, col) => (
            <ColumnHeader
              key={col}
              col={col}
              width={edges[col + 1]! - edges[col]!}
              picked={col >= area.left && col <= area.right}
              onResizeStart={(index, event) =>
                setResize({
                  col: index,
                  startX: event.clientX,
                  startW: edges[index + 1]! - edges[index]!,
                  width: edges[index + 1]! - edges[index]!,
                })
              }
            />
          ))}
        </div>
        {rows}
        <SelectionBox area={area} active={active} edges={edges} />
        {edit ? (
          <RefBoxes
            text={edit.text}
            picked={edit.picked}
            tabName={wb.tab.name}
            edges={edges}
            rowCount={rowCount}
            colCount={colCount}
          />
        ) : null}
        {edit ? (
          <CellEditor
            text={edit.text}
            row={active.row}
            left={edges[active.col]!}
            width={edges[active.col + 1]! - edges[active.col]!}
            focus={edit.source === "cell"}
            onChange={(text) => sheet.setEdit({ ...edit, text })}
            onKeyDown={sheet.onEditorKey}
          />
        ) : null}
      </div>
    </div>
  );
}
