import type { ErrorCode } from "~/features/formulas/values";
import { colIndex, MAX_ROWS } from "~/features/formulas/address";
import { ERROR_CODES } from "~/features/formulas/values";

// One end of a reference. A whole-column range has no row.
export type RefPoint = {
  row: number | null;
  col: number;
  rowAbs: boolean;
  colAbs: boolean;
};

export type RefToken = {
  kind: "ref";
  // The tab name as written, without quotes. Null means the formula's own tab.
  sheet: string | null;
  start: RefPoint;
  // Null for a single cell.
  end: RefPoint | null;
  from: number;
  to: number;
};

export type Token =
  | { kind: "num"; value: number; from: number; to: number }
  | { kind: "str"; value: string; from: number; to: number }
  | { kind: "bool"; value: boolean; from: number; to: number }
  | { kind: "err"; code: ErrorCode; from: number; to: number }
  | { kind: "func"; name: string; from: number; to: number }
  | { kind: "name"; name: string; from: number; to: number }
  | { kind: "op"; op: string; from: number; to: number }
  | RefToken;

const OPS = [
  "<>",
  "<=",
  ">=",
  "+",
  "-",
  "*",
  "/",
  "^",
  "&",
  "=",
  "<",
  ">",
  "%",
  "(",
  ")",
  ",",
  ";",
  ":",
];
const WORD = /[A-Za-z0-9_.$]/;
const CELL = /^(\$?)([A-Za-z]{1,3})(\$?)(\d{1,7})$/;
const COLUMN = /^(\$?)([A-Za-z]{1,3})$/;

function cellPoint(text: string): RefPoint | null {
  const match = CELL.exec(text);
  if (!match) return null;
  const col = colIndex(match[2]!);
  const row = Number(match[4]) - 1;
  if (col < 0 || row < 0 || row >= MAX_ROWS) return null;
  return { row, col, rowAbs: match[3] === "$", colAbs: match[1] === "$" };
}

function columnPoint(text: string): RefPoint | null {
  const match = COLUMN.exec(text);
  if (!match) return null;
  const col = colIndex(match[2]!);
  if (col < 0) return null;
  return { row: null, col, rowAbs: false, colAbs: match[1] === "$" };
}

/** Splits a formula (without its "=") into tokens with their positions. Throws on text it cannot read. */
export function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let at = 0;

  function readWord() {
    const begin = at;
    while (at < source.length && WORD.test(source[at]!)) at++;
    return source.slice(begin, at);
  }

  // A cell, cell range or column range after an optional tab name.
  function readRef(sheet: string | null, from: number): RefToken {
    const first = readWord();
    const cell = cellPoint(first);
    if (cell) {
      if (source[at] === ":") {
        const save = at;
        at++;
        const second = cellPoint(readWord());
        if (second)
          return { kind: "ref", sheet, start: cell, end: second, from, to: at };
        at = save;
      }
      return { kind: "ref", sheet, start: cell, end: null, from, to: at };
    }
    const column = columnPoint(first);
    if (column && source[at] === ":") {
      at++;
      const second = columnPoint(readWord());
      if (second)
        return { kind: "ref", sheet, start: column, end: second, from, to: at };
    }
    throw new Error(`Not a reference at ${from}`);
  }

  while (at < source.length) {
    const char = source[at]!;
    const from = at;
    if (/\s/.test(char)) {
      at++;
    } else if (/[0-9.]/.test(char)) {
      const match = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(source.slice(at));
      if (!match) throw new Error(`Bad number at ${at}`);
      // "1:3" style row ranges are not supported, so a digit run is always a number.
      at += match[0].length;
      tokens.push({ kind: "num", value: Number(match[0]), from, to: at });
    } else if (char === '"') {
      let value = "";
      at++;
      for (;;) {
        if (at >= source.length)
          throw new Error("Text without its closing quote");
        if (source[at] === '"') {
          if (source[at + 1] === '"') {
            value += '"';
            at += 2;
            continue;
          }
          at++;
          break;
        }
        value += source[at];
        at++;
      }
      tokens.push({ kind: "str", value, from, to: at });
    } else if (char === "'") {
      let sheet = "";
      at++;
      for (;;) {
        if (at >= source.length)
          throw new Error("Tab name without its closing quote");
        if (source[at] === "'") {
          if (source[at + 1] === "'") {
            sheet += "'";
            at += 2;
            continue;
          }
          at++;
          break;
        }
        sheet += source[at];
        at++;
      }
      if (source[at] !== "!")
        throw new Error("A quoted tab name needs ! and a cell");
      at++;
      tokens.push(readRef(sheet, from));
    } else if (char === "#") {
      const code = ERROR_CODES.find((item) => source.startsWith(item, at));
      if (!code) throw new Error(`Unknown error at ${at}`);
      at += code.length;
      tokens.push({ kind: "err", code, from, to: at });
    } else if (/[A-Za-z_$]/.test(char)) {
      const word = readWord();
      if (source[at] === "!") {
        at++;
        tokens.push(readRef(word, from));
      } else if (source[at] === "(" && /^[A-Za-z_][A-Za-z0-9_.]*$/.test(word)) {
        tokens.push({ kind: "func", name: word.toUpperCase(), from, to: at });
      } else if (cellPoint(word) || (columnPoint(word) && source[at] === ":")) {
        at = from;
        tokens.push(readRef(null, from));
      } else if (/^(true|false)$/i.test(word)) {
        tokens.push({
          kind: "bool",
          value: word.toUpperCase() === "TRUE",
          from,
          to: at,
        });
      } else {
        tokens.push({ kind: "name", name: word, from, to: at });
      }
    } else {
      const op = OPS.find((item) => source.startsWith(item, at));
      if (!op) throw new Error(`Unexpected "${char}" at ${at}`);
      at += op.length;
      tokens.push({ kind: "op", op: op === ";" ? "," : op, from, to: at });
    }
  }
  return tokens;
}
