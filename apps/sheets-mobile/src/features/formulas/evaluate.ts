import type { Cx, Item } from "~/features/formulas/functions";
import type { Ast } from "~/features/formulas/parse";
import type { RefToken } from "~/features/formulas/tokens";
import type { SheetError, Value } from "~/features/formulas/values";
import { cellKey, keyCol, keyRow } from "~/features/formulas/address";
import { FUNCTIONS, power } from "~/features/formulas/functions";
import { parseFormula } from "~/features/formulas/parse";
import {
  compareValues,
  isError,
  isFormula,
  literalValue,
  sheetError,
  toNumber,
  toText,
} from "~/features/formulas/values";

// The inputs of a workbook: per tab, what people typed, keyed by cellKey.
export type BookTab = { name: string; cells: Map<number, string> };
export type Book = { tabs: BookTab[] };

type Range = {
  tab: number;
  top: number;
  left: number;
  bottom: number;
  right: number;
};

// Ranges this large read only the cells that exist instead of walking every address.
const WALK_LIMIT = 10_000;

export type Evaluator = {
  value(tab: number, row: number, col: number): Value;
  // Every non-empty cell of a tab with its value.
  tabValues(tab: number): Map<number, Value>;
};

export function createEvaluator(book: Book): Evaluator {
  const parsed = new Map<string, Ast | null>();
  const memo = book.tabs.map(() => new Map<number, Value>());
  const busy = new Set<string>();
  const keysCache = new Map<number, number[]>();

  function keysOf(tab: number) {
    let keys = keysCache.get(tab);
    if (!keys) {
      keys = [...book.tabs[tab]!.cells.keys()].sort((a, b) => a - b);
      keysCache.set(tab, keys);
    }
    return keys;
  }

  function parse(input: string) {
    if (!parsed.has(input)) {
      try {
        parsed.set(input, parseFormula(input.slice(1)));
      } catch {
        parsed.set(input, null);
      }
    }
    return parsed.get(input)!;
  }

  function value(tab: number, row: number, col: number): Value {
    const key = cellKey(row, col);
    const known = memo[tab]!.get(key);
    if (known !== undefined) return known;
    const input = book.tabs[tab]!.cells.get(key);
    if (input === undefined) return null;
    if (!isFormula(input)) {
      const literal = literalValue(input);
      memo[tab]!.set(key, literal);
      return literal;
    }
    const id = `${tab}:${key}`;
    if (busy.has(id)) return sheetError("#CYCLE!");
    busy.add(id);
    const ast = parse(input);
    let result: Value;
    try {
      result = ast ? scalar(ast, tab) : sheetError("#ERROR!");
    } catch (error) {
      // Very long chains of formulas can run out of stack.
      if (!(error instanceof RangeError)) throw error;
      result = sheetError("#CYCLE!");
    }
    busy.delete(id);
    memo[tab]!.set(key, result);
    return result;
  }

  function tabOf(sheet: string | null, current: number) {
    if (sheet === null) return current;
    const wanted = sheet.toLowerCase();
    return book.tabs.findIndex((tab) => tab.name.toLowerCase() === wanted);
  }

  function lastRow(tab: number) {
    const keys = keysOf(tab);
    return keys.length ? keyRow(keys[keys.length - 1]!) : 0;
  }

  function rangeOf(ref: RefToken, current: number): Range | SheetError {
    const tab = tabOf(ref.sheet, current);
    if (tab < 0) return sheetError("#REF!");
    const end = ref.end ?? ref.start;
    const whole = ref.start.row === null || end.row === null;
    const rows = whole ? [0, lastRow(tab)] : [ref.start.row!, end.row!];
    return {
      tab,
      top: Math.min(rows[0]!, rows[1]!),
      bottom: Math.max(rows[0]!, rows[1]!),
      left: Math.min(ref.start.col, end.col),
      right: Math.max(ref.start.col, end.col),
    };
  }

  function rangeCells(range: Range) {
    const out: { row: number; col: number; value: Value }[] = [];
    const cells = book.tabs[range.tab]!.cells;
    const area =
      (range.bottom - range.top + 1) * (range.right - range.left + 1);
    if (area <= WALK_LIMIT) {
      for (let row = range.top; row <= range.bottom; row++) {
        for (let col = range.left; col <= range.right; col++) {
          if (cells.has(cellKey(row, col)))
            out.push({ row, col, value: value(range.tab, row, col) });
        }
      }
      return out;
    }
    for (const key of keysOf(range.tab)) {
      const row = keyRow(key);
      const col = keyCol(key);
      if (
        row < range.top ||
        row > range.bottom ||
        col < range.left ||
        col > range.right
      )
        continue;
      out.push({ row, col, value: value(range.tab, row, col) });
    }
    return out;
  }

  function argRange(ast: Ast, tab: number): Range | SheetError {
    if (ast.t !== "ref") return sheetError("#VALUE!");
    return rangeOf(ast.ref, tab);
  }

  function cxFor(tab: number): Cx {
    return {
      scalar: (ast) => scalar(ast, tab),
      items(args) {
        const out: Item[] = [];
        for (const arg of args) {
          if (arg.t === "ref" && (arg.ref.end || arg.ref.start.row === null)) {
            const range = rangeOf(arg.ref, tab);
            if (isError(range)) return range;
            for (const cell of rangeCells(range))
              out.push({ value: cell.value, fromRange: true });
          } else if (arg.t === "ref") {
            const range = rangeOf(arg.ref, tab);
            if (isError(range)) return range;
            const cell = value(range.tab, range.top, range.left);
            // A single referenced cell behaves like a range: empty and text cells do not break SUM.
            if (cell !== null) out.push({ value: cell, fromRange: true });
          } else {
            out.push({ value: scalar(arg, tab), fromRange: false });
          }
        }
        return out;
      },
      cells(ast) {
        const range = argRange(ast, tab);
        if (isError(range)) return range;
        return rangeCells(range).map((cell) => ({
          dr: cell.row - range.top,
          dc: cell.col - range.left,
          value: cell.value,
        }));
      },
      cellAt(ast, dr, dc) {
        const range = argRange(ast, tab);
        if (isError(range)) return range;
        return value(range.tab, range.top + dr, range.left + dc);
      },
    };
  }

  function scalar(ast: Ast, tab: number): Value {
    switch (ast.t) {
      case "num":
      case "str":
      case "bool":
        return ast.v;
      case "err":
        return sheetError(ast.code);
      case "name":
        return sheetError("#NAME?");
      case "ref": {
        const range = rangeOf(ast.ref, tab);
        if (isError(range)) return range;
        // A formula shows one value. A range in a cell's own formula is an error.
        if (ast.ref.end || ast.ref.start.row === null)
          return sheetError("#VALUE!");
        return value(range.tab, range.top, range.left);
      }
      case "neg": {
        const x = toNumber(scalar(ast.arg, tab));
        return isError(x) ? x : -x;
      }
      case "pct": {
        const x = toNumber(scalar(ast.arg, tab));
        return isError(x) ? x : x / 100;
      }
      case "call": {
        const fn = FUNCTIONS[ast.name];
        if (!fn) return sheetError("#NAME?");
        if (ast.args.length < fn.min || ast.args.length > fn.max)
          return sheetError("#N/A");
        return fn.run(ast.args, cxFor(tab));
      }
      case "bin":
        return binary(ast.op, scalar(ast.left, tab), scalar(ast.right, tab));
    }
  }

  function tabValues(tab: number) {
    const out = new Map<number, Value>();
    // Row order fills the memo top-down, so long chains like A2=A1+1 stay shallow.
    for (const key of keysOf(tab))
      out.set(key, value(tab, keyRow(key), keyCol(key)));
    return out;
  }

  return { value, tabValues };
}

function binary(op: string, left: Value, right: Value): Value {
  if (op === "&") {
    const a = toText(left);
    const b = toText(right);
    if (isError(a)) return a;
    if (isError(b)) return b;
    return a + b;
  }
  if (["=", "<>", "<", ">", "<=", ">="].includes(op)) {
    if (isError(left)) return left;
    if (isError(right)) return right;
    const order = compareValues(left, right);
    switch (op) {
      case "=":
        return order === 0;
      case "<>":
        return order !== 0;
      case "<":
        return order < 0;
      case ">":
        return order > 0;
      case "<=":
        return order <= 0;
      default:
        return order >= 0;
    }
  }
  const a = toNumber(left);
  const b = toNumber(right);
  if (isError(a)) return a;
  if (isError(b)) return b;
  switch (op) {
    case "+":
      return finite(a + b);
    case "-":
      return finite(a - b);
    case "*":
      return finite(a * b);
    case "/":
      return b === 0 ? sheetError("#DIV/0!") : finite(a / b);
    default:
      return power(a, b);
  }
}

function finite(value: number): Value {
  return Number.isFinite(value) ? value : sheetError("#NUM!");
}
