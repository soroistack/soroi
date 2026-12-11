import type { RefPoint, RefToken } from "~/features/formulas/tokens";
import { colName, MAX_COLS, MAX_ROWS } from "~/features/formulas/address";
import { tokenize } from "~/features/formulas/tokens";
import { isFormula } from "~/features/formulas/values";

// A new version of a reference, or null when it points at nothing now (it becomes #REF!).
type MapRef = (
  ref: RefToken,
) => { sheet: string | null; start: RefPoint; end: RefPoint | null } | null;

export function pointText(point: RefPoint) {
  const col = `${point.colAbs ? "$" : ""}${colName(point.col)}`;
  if (point.row === null) return col;
  return `${col}${point.rowAbs ? "$" : ""}${point.row + 1}`;
}

export function sheetPrefix(sheet: string) {
  return /^[A-Za-z_][A-Za-z0-9_.]*$/.test(sheet) &&
    !/^[A-Za-z]{1,3}\d+$/.test(sheet)
    ? `${sheet}!`
    : `'${sheet.replaceAll("'", "''")}'!`;
}

function refText(ref: {
  sheet: string | null;
  start: RefPoint;
  end: RefPoint | null;
}) {
  const prefix = ref.sheet === null ? "" : sheetPrefix(ref.sheet);
  return `${prefix}${pointText(ref.start)}${ref.end ? `:${pointText(ref.end)}` : ""}`;
}

/** Rewrites every reference of a formula and keeps the rest of its text. Other input stays as it is. */
export function mapRefs(input: string, map: MapRef) {
  if (!isFormula(input)) return input;
  const source = input.slice(1);
  let tokens;
  try {
    tokens = tokenize(source);
  } catch {
    return input;
  }
  let out = "";
  let at = 0;
  for (const token of tokens) {
    if (token.kind !== "ref") continue;
    const next = map(token);
    out += source.slice(at, token.from) + (next ? refText(next) : "#REF!");
    at = token.to;
  }
  return `=${out}${source.slice(at)}`;
}

function inBounds(point: RefPoint) {
  return (
    point.col >= 0 &&
    point.col < MAX_COLS &&
    (point.row === null || (point.row >= 0 && point.row < MAX_ROWS))
  );
}

/** The formula as it reads after a copy that moves it by rows and columns. $ parts stay. */
export function shiftFormula(input: string, rows: number, cols: number) {
  if (rows === 0 && cols === 0) return input;
  const move = (point: RefPoint): RefPoint => ({
    ...point,
    row: point.row === null || point.rowAbs ? point.row : point.row + rows,
    col: point.colAbs ? point.col : point.col + cols,
  });
  return mapRefs(input, (ref) => {
    const start = move(ref.start);
    const end = ref.end ? move(ref.end) : null;
    if (!inBounds(start) || (end && !inBounds(end))) return null;
    return { sheet: ref.sheet, start, end };
  });
}

export type Edit = { axis: "row" | "col"; at: number; count: number };

/**
 * The formula after rows or columns were inserted (count > 0) or deleted (count < 0) at `at` in tab `tabName`.
 * `ownTab` says whether the formula lives in that tab, so its plain references count too.
 */
export function adjustForEdit(
  input: string,
  edit: Edit,
  tabName: string,
  ownTab: boolean,
) {
  const wanted = tabName.toLowerCase();
  const touched = (ref: RefToken) =>
    ref.sheet === null ? ownTab : ref.sheet.toLowerCase() === wanted;
  const index = (point: RefPoint) =>
    edit.axis === "row" ? point.row : point.col;
  const withIndex = (point: RefPoint, value: number): RefPoint =>
    edit.axis === "row" ? { ...point, row: value } : { ...point, col: value };

  return mapRefs(input, (ref) => {
    if (!touched(ref)) return ref;
    const start = index(ref.start);
    const end = ref.end ? index(ref.end) : start;
    // Whole columns have no row to move.
    if (start === null || end === null) return ref;
    const lo = Math.min(start, end);
    const hi = Math.max(start, end);
    let newLo = lo;
    let newHi = hi;
    if (edit.count > 0) {
      if (lo >= edit.at) newLo += edit.count;
      if (hi >= edit.at) newHi += edit.count;
    } else {
      const gone = -edit.count;
      const last = edit.at + gone - 1;
      const shift = (value: number) => (value > last ? value - gone : value);
      if (lo >= edit.at && hi <= last) return null;
      newLo = lo >= edit.at && lo <= last ? edit.at : shift(lo);
      newHi = hi >= edit.at && hi <= last ? edit.at - 1 : shift(hi);
    }
    const flipped = start > end;
    return {
      sheet: ref.sheet,
      start: withIndex(ref.start, flipped ? newHi : newLo),
      end: ref.end ? withIndex(ref.end, flipped ? newLo : newHi) : null,
    };
  });
}

/** The formula after a tab was renamed. Only references that name the tab change. */
export function renameTabRefs(input: string, from: string, to: string) {
  const wanted = from.toLowerCase();
  return mapRefs(input, (ref) =>
    ref.sheet !== null && ref.sheet.toLowerCase() === wanted
      ? { ...ref, sheet: to }
      : ref,
  );
}
