import type { Ast } from "~/features/formulas/parse";
import type { SheetError, Value } from "~/features/formulas/values";
import {
  compareValues,
  isError,
  literalValue,
  sheetError,
  toBool,
  toNumber,
  toText,
} from "~/features/formulas/values";

// One value of a function's arguments. Ranges skip text and TRUE/FALSE in sums, plain arguments do not.
export type Item = { value: Value; fromRange: boolean };

export interface Cx {
  scalar(ast: Ast): Value;
  // The values of every argument in order: a range gives its non-empty cells.
  items(args: Ast[]): Item[] | SheetError;
  // A range argument's cells in row order, with their offset from its top left cell.
  cells(ast: Ast): { dr: number; dc: number; value: Value }[] | SheetError;
  // The value at an offset from a range argument's top left cell.
  cellAt(ast: Ast, dr: number, dc: number): Value;
}

type Fn = { min: number; max: number; run: (args: Ast[], cx: Cx) => Value };

function numbers(items: Item[]): number[] | SheetError {
  const out: number[] = [];
  for (const item of items) {
    if (isError(item.value)) return item.value;
    if (item.fromRange) {
      if (typeof item.value === "number") out.push(item.value);
      continue;
    }
    const number = toNumber(item.value);
    if (isError(number)) return number;
    out.push(number);
  }
  return out;
}

function aggregate(pick: (values: number[]) => Value): Fn["run"] {
  return (args, cx) => {
    const items = cx.items(args);
    if (isError(items)) return items;
    const values = numbers(items);
    return isError(values) ? values : pick(values);
  };
}

function numberArg(ast: Ast | undefined, cx: Cx, fallback: number) {
  return ast === undefined ? fallback : toNumber(cx.scalar(ast));
}

function textArg(ast: Ast, cx: Cx) {
  return toText(cx.scalar(ast));
}

function unaryNumber(run: (x: number) => Value): Fn {
  return {
    min: 1,
    max: 1,
    run: (args, cx) => {
      const x = toNumber(cx.scalar(args[0]!));
      return isError(x) ? x : run(x);
    },
  };
}

function unaryText(run: (x: string) => Value): Fn {
  return {
    min: 1,
    max: 1,
    run: (args, cx) => {
      const x = textArg(args[0]!, cx);
      return isError(x) ? x : run(x);
    },
  };
}

// Half away from zero, after the float noise is gone: ROUND(1.005, 2) is 1.01.
export function roundHalfAway(value: number, digits: number) {
  const factor = 10 ** Math.trunc(digits);
  const scaled = Number((Math.abs(value) * factor).toPrecision(15));
  return (Math.sign(value) * Math.round(scaled)) / factor;
}

function logic(
  combine: (a: boolean, b: boolean) => boolean,
  start: boolean,
): Fn["run"] {
  return (args, cx) => {
    const items = cx.items(args);
    if (isError(items)) return items;
    let result = start;
    let seen = false;
    for (const item of items) {
      if (isError(item.value)) return item.value;
      if (item.fromRange && typeof item.value === "string") continue;
      const bool = toBool(item.value);
      if (isError(bool)) return bool;
      result = combine(result, bool);
      seen = true;
    }
    return seen ? result : sheetError("#VALUE!");
  };
}

/** A COUNTIF criterion like 5, ">3", "<>done" or "apple" as a test of one cell. */
export function criterion(value: Value): (cell: Value) => boolean {
  let op = "=";
  let target: Value = value;
  if (typeof value === "string") {
    const match = /^(<=|>=|<>|<|>|=)(.*)$/s.exec(value);
    if (match) {
      op = match[1]!;
      target = literalValue(match[2]!);
    }
  }
  return (cell) => {
    if (isError(cell) || isError(target)) return false;
    const empty = cell === null || cell === "";
    if (target === null || target === "") return op === "<>" ? !empty : empty;
    const sameType = typeof cell === typeof target;
    if (!sameType) return op === "<>";
    const order = compareValues(cell, target);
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
  };
}

export const FUNCTIONS: Record<string, Fn> = {
  SUM: {
    min: 1,
    max: 255,
    run: aggregate((v) => v.reduce((a, b) => a + b, 0)),
  },
  AVERAGE: {
    min: 1,
    max: 255,
    run: aggregate((v) =>
      v.length
        ? v.reduce((a, b) => a + b, 0) / v.length
        : sheetError("#DIV/0!"),
    ),
  },
  MIN: {
    min: 1,
    max: 255,
    run: aggregate((v) => (v.length ? Math.min(...v) : 0)),
  },
  MAX: {
    min: 1,
    max: 255,
    run: aggregate((v) => (v.length ? Math.max(...v) : 0)),
  },
  COUNT: {
    min: 1,
    max: 255,
    run: (args, cx) => {
      const items = cx.items(args);
      if (isError(items)) return items;
      return items.filter((item) =>
        item.fromRange
          ? typeof item.value === "number"
          : !isError(item.value) &&
            !isError(toNumber(item.value)) &&
            item.value !== null,
      ).length;
    },
  },
  COUNTA: {
    min: 1,
    max: 255,
    run: (args, cx) => {
      const items = cx.items(args);
      if (isError(items)) return items;
      return items.filter((item) => item.value !== null && item.value !== "")
        .length;
    },
  },
  IF: {
    min: 2,
    max: 3,
    run: (args, cx) => {
      const test = toBool(cx.scalar(args[0]!));
      if (isError(test)) return test;
      if (test) return cx.scalar(args[1]!);
      return args[2] ? cx.scalar(args[2]) : false;
    },
  },
  IFERROR: {
    min: 2,
    max: 2,
    run: (args, cx) => {
      const value = cx.scalar(args[0]!);
      return isError(value) ? cx.scalar(args[1]!) : value;
    },
  },
  AND: { min: 1, max: 255, run: logic((a, b) => a && b, true) },
  OR: { min: 1, max: 255, run: logic((a, b) => a || b, false) },
  NOT: {
    min: 1,
    max: 1,
    run: (args, cx) => {
      const value = toBool(cx.scalar(args[0]!));
      return isError(value) ? value : !value;
    },
  },
  ROUND: {
    min: 1,
    max: 2,
    run: (args, cx) => {
      const x = toNumber(cx.scalar(args[0]!));
      const digits = numberArg(args[1], cx, 0);
      if (isError(x)) return x;
      if (isError(digits)) return digits;
      return roundHalfAway(x, digits);
    },
  },
  INT: unaryNumber((x) => Math.floor(x)),
  ABS: unaryNumber((x) => Math.abs(x)),
  SQRT: unaryNumber((x) => (x < 0 ? sheetError("#NUM!") : Math.sqrt(x))),
  MOD: {
    min: 2,
    max: 2,
    run: (args, cx) => {
      const a = toNumber(cx.scalar(args[0]!));
      const b = toNumber(cx.scalar(args[1]!));
      if (isError(a)) return a;
      if (isError(b)) return b;
      if (b === 0) return sheetError("#DIV/0!");
      return a - b * Math.floor(a / b);
    },
  },
  POWER: {
    min: 2,
    max: 2,
    run: (args, cx) => {
      const a = toNumber(cx.scalar(args[0]!));
      const b = toNumber(cx.scalar(args[1]!));
      if (isError(a)) return a;
      if (isError(b)) return b;
      return power(a, b);
    },
  },
  CONCAT: { min: 1, max: 255, run: concat },
  CONCATENATE: { min: 1, max: 255, run: concat },
  LEN: unaryText((x) => [...x].length),
  UPPER: unaryText((x) => x.toUpperCase()),
  LOWER: unaryText((x) => x.toLowerCase()),
  TRIM: unaryText((x) => x.trim().replace(/ +/g, " ")),
  LEFT: { min: 1, max: 2, run: (args, cx) => slice(args, cx, "left") },
  RIGHT: { min: 1, max: 2, run: (args, cx) => slice(args, cx, "right") },
  SUMIF: {
    min: 2,
    max: 3,
    run: (args, cx) => {
      const cells = cx.cells(args[0]!);
      if (isError(cells)) return cells;
      const test = criterion(cx.scalar(args[1]!));
      let sum = 0;
      for (const cell of cells) {
        if (!test(cell.value)) continue;
        const value = args[2]
          ? cx.cellAt(args[2], cell.dr, cell.dc)
          : cell.value;
        if (isError(value)) return value;
        if (typeof value === "number") sum += value;
      }
      return sum;
    },
  },
  COUNTIF: {
    min: 2,
    max: 2,
    run: (args, cx) => {
      const cells = cx.cells(args[0]!);
      if (isError(cells)) return cells;
      const test = criterion(cx.scalar(args[1]!));
      return cells.filter((cell) => test(cell.value)).length;
    },
  },
};

export function power(a: number, b: number): Value {
  if (a === 0 && b < 0) return sheetError("#DIV/0!");
  const result = a ** b;
  return Number.isFinite(result) ? result : sheetError("#NUM!");
}

function concat(args: Ast[], cx: Cx): Value {
  const items = cx.items(args);
  if (isError(items)) return items;
  let out = "";
  for (const item of items) {
    const text = toText(item.value);
    if (isError(text)) return text;
    out += text;
  }
  return out;
}

function slice(args: Ast[], cx: Cx, side: "left" | "right"): Value {
  const text = textArg(args[0]!, cx);
  const count = numberArg(args[1], cx, 1);
  if (isError(text)) return text;
  if (isError(count)) return count;
  if (count < 0) return sheetError("#VALUE!");
  const chars = [...text];
  const n = Math.floor(count);
  return side === "left"
    ? chars.slice(0, n).join("")
    : chars.slice(Math.max(0, chars.length - n)).join("");
}
