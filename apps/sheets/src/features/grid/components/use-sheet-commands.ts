import type { ClipboardEvent, KeyboardEvent } from "react";
import type { WorkbookState } from "~/features/grid/components/use-workbook";
import type {
  CellChange,
  Copied,
  GridCell,
  Picked,
  Pos,
  Selection,
} from "~/features/grid/selection";
import type { CellFormat } from "~/features/workbooks/format";
import { useRef, useState } from "react";
import { parseDelimited, writeDelimited } from "~/features/csv/delimited";
import { cellKey, keyCol, keyRow } from "~/features/formulas/address";
import { displayValue } from "~/features/formulas/values";
import {
  areaOf,
  cellsIn,
  clampPos,
  fill,
  jump,
  livePick,
  pasteChanges,
  pickAt,
  pickCell,
  START,
} from "~/features/grid/selection";
import { formatOf, isPlain, PLAIN } from "~/features/workbooks/format";

export type EditState = {
  text: string;
  // "type" started with a key press: arrows end the edit. "edit" came from Enter, F2 or a double click.
  mode: "type" | "edit";
  // Where the person types: in the cell or in the formula bar.
  source: "cell" | "bar";
  // The reference added by the last click, drag or arrow key. The next one replaces or extends it.
  picked?: Picked;
};

const PAGE_ROWS = 20;

export function useSheetCommands(
  wb: WorkbookState,
  focusGrid: () => void,
  onNewTab: () => void,
) {
  const [selection, setSelection] = useState<Selection>(START);
  const [edit, setEdit] = useState<EditState | null>(null);
  const copied = useRef<Copied | null>(null);
  const active = selection.anchor;
  const area = areaOf(selection);

  const cellAt = (row: number, col: number): GridCell | undefined =>
    wb.cells.get(cellKey(row, col));
  const has = (row: number, col: number) => wb.cells.has(cellKey(row, col));
  const lastData = () => {
    let row = 0;
    let col = 0;
    for (const key of wb.cells.keys()) {
      row = Math.max(row, keyRow(key));
      col = Math.max(col, keyCol(key));
    }
    return { row, col };
  };

  function select(pos: Pos, extend = false) {
    const next = clampPos(pos);
    setSelection((current) =>
      extend
        ? { anchor: current.anchor, focus: next }
        : { anchor: next, focus: next },
    );
  }

  function startEdit(
    mode: EditState["mode"],
    text?: string,
    source: EditState["source"] = "cell",
  ) {
    setEdit({
      mode,
      source,
      text: text ?? cellAt(active.row, active.col)?.input ?? "",
    });
  }

  function commit(move: { dr: number; dc: number } | null) {
    if (edit) {
      const old = cellAt(active.row, active.col);
      if ((old?.input ?? "") !== edit.text) {
        wb.writeCells([{ ...active, input: edit.text, ...formatOf(old) }]);
      }
      setEdit(null);
    }
    if (move) select({ row: active.row + move.dr, col: active.col + move.dc });
    focusGrid();
  }

  function cancel() {
    setEdit(null);
    focusGrid();
  }

  // While a formula is typed, a click on another cell adds its address. A drag or Shift makes a range.
  function pickRef(pos: Pos, extend = false) {
    if (!edit) return false;
    if (!extend && pos.row === active.row && pos.col === active.col)
      return false;
    const next = pickCell(edit.text, edit.picked, clampPos(pos), extend);
    if (!next) return false;
    setEdit({ ...edit, ...next });
    return true;
  }

  function clearArea() {
    const changes = cellsIn(area)
      .map((pos) => ({ pos, cell: cellAt(pos.row, pos.col) }))
      .filter(({ cell }) => cell && cell.input !== "")
      .map(({ pos, cell }) => ({ ...pos, ...cell!, input: "" }));
    wb.writeCells(changes);
  }

  // Applies a format to every cell of the selection and keeps what the cells hold.
  function setFormat(patch: Partial<CellFormat>) {
    wb.writeCells(
      cellsIn(area).map((pos) => {
        const cell = cellAt(pos.row, pos.col);
        return {
          ...pos,
          input: cell?.input ?? "",
          ...formatOf(cell),
          ...patch,
        };
      }),
    );
    focusGrid();
  }

  function toggle(key: "bold" | "italic") {
    const on = cellsIn(area).every((pos) => cellAt(pos.row, pos.col)?.[key]);
    setFormat({ [key]: !on });
  }

  function clearFormat() {
    const changes = cellsIn(area)
      .map((pos) => ({ pos, cell: cellAt(pos.row, pos.col) }))
      .filter(({ cell }) => cell && !isPlain(cell))
      .map(({ pos, cell }) => ({ ...pos, input: cell!.input, ...PLAIN }));
    wb.writeCells(changes);
    focusGrid();
  }

  function undoRedo(step: ReturnType<WorkbookState["undo"]>) {
    const first = step?.before[0];
    if (first && step.tabId === wb.tab.id)
      select({ row: first.row, col: first.col });
  }

  function writeChanges(changes: CellChange[]) {
    wb.writeCells(changes);
    const last = changes[changes.length - 1];
    if (last && changes.length > 1)
      setSelection({
        anchor: { row: changes[0]!.row, col: changes[0]!.col },
        focus: { row: last.row, col: last.col },
      });
  }

  function onGridKey(event: KeyboardEvent) {
    if (edit) return;
    const mod = event.ctrlKey || event.metaKey;
    const key = event.key;
    const arrows: Record<string, [number, number]> = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    };
    const arrow = arrows[key];
    if (arrow) {
      event.preventDefault();
      const from = event.shiftKey ? selection.focus : active;
      const last = lastData();
      const to = mod
        ? jump(from, arrow[0], arrow[1], has, {
            row: Math.max(last.row, from.row),
            col: Math.max(last.col, from.col),
          })
        : { row: from.row + arrow[0], col: from.col + arrow[1] };
      select(to, event.shiftKey);
      return;
    }
    if (mod) {
      const lower = key.toLowerCase();
      const run: Record<string, () => void> = {
        b: () => toggle("bold"),
        i: () => toggle("italic"),
        z: () => undoRedo(event.shiftKey ? wb.redo() : wb.undo()),
        y: () => undoRedo(wb.redo()),
        d: () => writeChanges(fill(area, "down", cellAt)),
        r: () => writeChanges(fill(area, "right", cellAt)),
        a: () => {
          const last = lastData();
          setSelection({ anchor: { row: 0, col: 0 }, focus: last });
        },
        home: () => select({ row: 0, col: 0 }),
        // Browsers keep Ctrl+T, so this works only where the page gets it, as in the Mac app.
        t: onNewTab,
      };
      const action = run[lower];
      if (action) {
        event.preventDefault();
        action();
      }
      return;
    }
    if (key === "F11" && event.shiftKey) {
      event.preventDefault();
      onNewTab();
      return;
    }
    switch (key) {
      case "Enter":
      case "F2":
        event.preventDefault();
        startEdit("edit");
        return;
      case "Tab":
        event.preventDefault();
        select({
          row: active.row,
          col: active.col + (event.shiftKey ? -1 : 1),
        });
        return;
      case "Delete":
      case "Backspace":
        event.preventDefault();
        clearArea();
        return;
      case "Escape":
        select(active);
        return;
      case "Home":
        event.preventDefault();
        select({ row: active.row, col: 0 }, event.shiftKey);
        return;
      case "PageDown":
      case "PageUp":
        event.preventDefault();
        select(
          {
            row: active.row + (key === "PageDown" ? PAGE_ROWS : -PAGE_ROWS),
            col: active.col,
          },
          event.shiftKey,
        );
        return;
    }
    if (key.length === 1 && !event.altKey) {
      event.preventDefault();
      startEdit("type", key);
    }
  }

  function onEditorKey(event: KeyboardEvent<HTMLInputElement>) {
    if (!edit) return;
    const key = event.key;
    if (key === "Enter") {
      event.preventDefault();
      commit({ dr: event.shiftKey ? -1 : 1, dc: 0 });
    } else if (key === "Tab") {
      event.preventDefault();
      commit({ dr: 0, dc: event.shiftKey ? -1 : 1 });
    } else if (key === "Escape") {
      event.preventDefault();
      cancel();
    } else if (edit.mode === "type" && edit.source === "cell") {
      const moves: Record<string, [number, number]> = {
        ArrowUp: [-1, 0],
        ArrowDown: [1, 0],
        ArrowLeft: [0, -1],
        ArrowRight: [0, 1],
      };
      const move = moves[key];
      if (!move) return;
      // Where a formula has room for a reference, arrows point at cells. Shift makes a range.
      if (pickAt(edit.text, edit.picked) !== null) {
        event.preventDefault();
        const live = livePick(edit.text, edit.picked);
        const from = live ? live.focus : active;
        const next = pickCell(
          edit.text,
          edit.picked,
          clampPos({ row: from.row + move[0], col: from.col + move[1] }),
          event.shiftKey && live !== null,
        );
        if (next) setEdit({ ...edit, ...next });
      } else if (!edit.text.startsWith("=")) {
        event.preventDefault();
        commit({ dr: move[0], dc: move[1] });
      }
    }
  }

  function copyArea(event: ClipboardEvent) {
    if (edit) return false;
    event.preventDefault();
    const rows: (GridCell | undefined)[][] = [];
    const shown: string[][] = [];
    for (let row = area.top; row <= area.bottom; row++) {
      const line: (GridCell | undefined)[] = [];
      const text: string[] = [];
      for (let col = area.left; col <= area.right; col++) {
        line.push(cellAt(row, col));
        text.push(displayValue(wb.values.get(cellKey(row, col)) ?? null));
      }
      rows.push(line);
      shown.push(text);
    }
    // Other apps get the shown values. A paste back into Sheets uses the formulas.
    const text = writeDelimited(shown, "\t");
    event.clipboardData.setData("text/plain", text);
    copied.current = {
      text,
      origin: { row: area.top, col: area.left },
      cells: rows,
    };
    return true;
  }

  function onPaste(event: ClipboardEvent) {
    if (edit) return;
    event.preventDefault();
    const text = event.clipboardData.getData("text/plain");
    const own = copied.current?.text === text ? copied.current : null;
    const rows = own
      ? own.cells
      : parseDelimited(text, "\t").map((line) =>
          line.map((input) => ({ input, ...PLAIN })),
        );
    const changes = pasteChanges(area, rows, own?.origin ?? null);
    if (changes.length > 100_000) return;
    writeChanges(changes);
  }

  return {
    selection,
    setSelection,
    area,
    active,
    edit,
    setEdit,
    select,
    startEdit,
    commit,
    cancel,
    pickRef,
    setFormat,
    toggle,
    clearFormat,
    clearArea,
    onGridKey,
    onEditorKey,
    onCopy: copyArea,
    onCut: (event: ClipboardEvent) => {
      if (copyArea(event)) clearArea();
    },
    onPaste,
    activeCell: cellAt(active.row, active.col),
  };
}

export type SheetCommands = ReturnType<typeof useSheetCommands>;
