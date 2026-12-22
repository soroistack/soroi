// Cell addresses. Rows and columns are 0-based inside the app and 1-based with letters for people (A1).

export const MAX_ROWS = 1_048_576;
export const MAX_COLS = 16_384;

export function colName(col: number) {
  let name = "";
  let rest = col + 1;
  while (rest > 0) {
    const digit = (rest - 1) % 26;
    name = String.fromCharCode(65 + digit) + name;
    rest = Math.floor((rest - 1) / 26);
  }
  return name;
}

/** The 0-based column of letters like "AB", or -1 when they are not a column. */
export function colIndex(letters: string) {
  if (!/^[A-Za-z]{1,3}$/.test(letters)) return -1;
  let col = 0;
  for (const char of letters.toUpperCase())
    col = col * 26 + (char.charCodeAt(0) - 64);
  return col <= MAX_COLS ? col - 1 : -1;
}

export function cellName(row: number, col: number) {
  return `${colName(col)}${row + 1}`;
}

/** "B3" to { row: 2, col: 1 }. Dollar signs are allowed. Null when it is not a cell. */
export function parseCellName(text: string) {
  const match = /^\$?([A-Za-z]{1,3})\$?(\d{1,7})$/.exec(text.trim());
  if (!match) return null;
  const col = colIndex(match[1]!);
  const row = Number(match[2]) - 1;
  if (col < 0 || row < 0 || row >= MAX_ROWS) return null;
  return { row, col };
}

export type Area = { top: number; left: number; bottom: number; right: number };

/** "A1:C3" or "B2" to an area. Null when it is neither. */
export function parseArea(text: string): Area | null {
  const [from, to, extra] = text.split(":");
  if (extra !== undefined || from === undefined) return null;
  const start = parseCellName(from);
  const end = to === undefined ? start : parseCellName(to);
  if (!start || !end) return null;
  return {
    top: Math.min(start.row, end.row),
    left: Math.min(start.col, end.col),
    bottom: Math.max(start.row, end.row),
    right: Math.max(start.col, end.col),
  };
}

export function areaName(area: Area) {
  const start = cellName(area.top, area.left);
  if (area.top === area.bottom && area.left === area.right) return start;
  return `${start}:${cellName(area.bottom, area.right)}`;
}

export function cellKey(row: number, col: number) {
  return row * MAX_COLS + col;
}

export function keyRow(key: number) {
  return Math.floor(key / MAX_COLS);
}

export function keyCol(key: number) {
  return key % MAX_COLS;
}
