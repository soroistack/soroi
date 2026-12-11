import type { Workbook } from "~/features/book/model";
import type { Evaluator } from "~/features/formulas/evaluate";
import type {
  CellChange,
  Picked,
  Pos,
  Selection,
} from "~/features/grid/selection";
import type { Fill } from "~/features/workbooks/format";
import { useState } from "react";
import { setCells } from "~/features/book/edits";
import { cellKey, MAX_ROWS } from "~/features/formulas/address";
import { parseNumber } from "~/features/formulas/values";
import {
  areaOf,
  cellsIn,
  livePick,
  pickCell,
  START,
} from "~/features/grid/selection";
import { changeBook } from "~/features/store/books";
import { ALIGNS, formatOf, NUMBER_FORMATS } from "~/features/workbooks/format";

export type Keyboard = "number" | "text";

export type CellEdit = {
  pos: Pos;
  text: string;
  // What the cell held when the edit began, so an unchanged cell is not written.
  original: string;
  picked: Picked | null;
};

function samePos(a: Pos, b: Pos) {
  return a.row === b.row && a.col === b.col;
}

/**
 * The state of an open sheet: the picked cells, the cell being edited and the keyboard for it.
 * A tap only picks a cell; a second tap on it (or a tap on the cell bar) starts the edit, so a stray
 * tap never changes a cell.
 */
export function useSheetEditor(
  book: Workbook | undefined,
  tabIndex: number,
  evaluator: Evaluator | null,
) {
  const [selection, setSelection] = useState<Selection>(START);
  const [edit, setEdit] = useState<CellEdit | null>(null);
  const [keyboard, setKeyboard] = useState<Keyboard>("text");
  const [reveal, setReveal] = useState(0);
  const tab = book?.tabs[tabIndex];

  const cellAt = (pos: Pos) => tab?.cells.get(cellKey(pos.row, pos.col));
  const valueAt = (pos: Pos) =>
    evaluator && pos.row >= 0
      ? evaluator.value(tabIndex, pos.row, pos.col)
      : null;

  function write(changes: CellChange[]) {
    if (!book) return;
    changeBook(book.id, (current) => setCells(current, tabIndex, changes));
  }

  // Numbers get the number keyboard. So does an empty cell under a number, for typing down a column.
  function keyboardFor(pos: Pos): Keyboard {
    const here = valueAt(pos);
    if (typeof here === "number") return "number";
    if (here === null || here === "") {
      const above = valueAt({ row: pos.row - 1, col: pos.col });
      if (typeof above === "number") return "number";
    }
    return "text";
  }

  function open(pos: Pos, text?: string) {
    const input = cellAt(pos)?.input ?? "";
    setKeyboard(text === undefined ? keyboardFor(pos) : "text");
    setEdit({ pos, text: text ?? input, original: input, picked: null });
  }

  function save(current: CellEdit) {
    if (current.text === current.original) return;
    write([
      { ...current.pos, input: current.text, ...formatOf(cellAt(current.pos)) },
    ]);
  }

  /** Starts editing the active cell, with its own text or with `text`. */
  function startEdit(text?: string) {
    open(selection.anchor, text);
  }

  function setText(text: string) {
    setEdit((current) => (current ? { ...current, text } : current));
  }

  function commit(next?: "down") {
    if (!edit) return;
    save(edit);
    if (next !== "down") {
      setEdit(null);
      return;
    }
    const pos = {
      row: Math.min(MAX_ROWS - 1, edit.pos.row + 1),
      col: edit.pos.col,
    };
    setSelection({ anchor: pos, focus: pos });
    const input = cellAt(pos)?.input ?? "";
    setEdit({ pos, text: input, original: input, picked: null });
    // A number typed in goes on with the number pad, for a column of figures.
    if (parseNumber(edit.text) !== null) setKeyboard("number");
    setReveal((n) => n + 1);
  }

  function cancel() {
    setEdit(null);
  }

  function tapCell(pos: Pos) {
    if (edit) {
      // A tap in a formula puts the cell's address in, as a click does on the web.
      const picked = pickCell(edit.text, edit.picked, pos, false);
      if (picked) {
        setEdit({ ...edit, text: picked.text, picked: picked.picked });
        return;
      }
      save(edit);
      setEdit(null);
      setSelection({ anchor: pos, focus: pos });
      return;
    }
    const single = samePos(selection.anchor, selection.focus);
    if (single && samePos(selection.anchor, pos)) open(pos);
    else setSelection({ anchor: pos, focus: pos });
  }

  function dragCell(pos: Pos) {
    if (edit) {
      const picked = pickCell(edit.text, edit.picked, pos, true);
      if (picked && picked.text !== edit.text)
        setEdit({ ...edit, text: picked.text, picked: picked.picked });
      return;
    }
    if (!samePos(selection.focus, pos))
      setSelection({ anchor: selection.anchor, focus: pos });
  }

  // While a formula is typed, a drag grows the reference just put in. Else it grows the selection.
  const live = edit ? livePick(edit.text, edit.picked) : null;
  const dragFrom: Selection | null = edit
    ? live
      ? { anchor: live.anchor, focus: live.focus }
      : null
    : selection;

  const area = areaOf(selection);
  const picked = cellsIn(area);
  const active = cellAt(selection.anchor);
  const activeFormat = formatOf(active);

  function restyle(
    change: (
      cell: ReturnType<typeof formatOf>,
    ) => Partial<ReturnType<typeof formatOf>>,
  ) {
    write(
      picked.map((pos) => {
        const cell = cellAt(pos);
        const format = formatOf(cell);
        return {
          ...pos,
          input: cell?.input ?? "",
          ...format,
          ...change(format),
        };
      }),
    );
  }

  const format = {
    active: activeFormat,
    toggleBold: () => restyle(() => ({ bold: !activeFormat.bold })),
    toggleItalic: () => restyle(() => ({ italic: !activeFormat.italic })),
    /** Natural, then left, centre, right. */
    cycleAlign: () => {
      const at = activeFormat.align ? ALIGNS.indexOf(activeFormat.align) : -1;
      const align = at + 1 < ALIGNS.length ? ALIGNS[at + 1]! : null;
      restyle(() => ({ align }));
    },
    /** Plain, then number, percent, euro. */
    cycleNumberFormat: () => {
      const at = activeFormat.numberFormat
        ? NUMBER_FORMATS.indexOf(activeFormat.numberFormat)
        : -1;
      const numberFormat =
        at + 1 < NUMBER_FORMATS.length ? NUMBER_FORMATS[at + 1]! : null;
      restyle(() => ({ numberFormat }));
    },
    setFill: (fill: Fill | null) => restyle(() => ({ fill })),
    clear: () =>
      write(picked.map((pos) => ({ ...pos, input: "", ...formatOf(null) }))),
  };

  /** A new tab shows from its top left cell. */
  function resetSelection() {
    setEdit(null);
    setSelection(START);
  }

  return {
    selection,
    edit,
    keyboard,
    setKeyboard,
    reveal,
    dragFrom,
    active,
    startEdit,
    setText,
    commit,
    cancel,
    tapCell,
    dragCell,
    format,
    resetSelection,
  };
}
