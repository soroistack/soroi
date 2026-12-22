// Cell values. Desktop soroi-sheets has the same rules in Rust (formula/values.rs); cases.json tests both.

export const ERROR_CODES = [
  "#DIV/0!",
  "#REF!",
  "#VALUE!",
  "#NAME?",
  "#NUM!",
  "#N/A",
  "#CYCLE!",
  "#ERROR!",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];
export type SheetError = { error: ErrorCode };
// null is an empty cell.
export type Value = number | string | boolean | null | SheetError;

export function sheetError(code: ErrorCode): SheetError {
  return { error: code };
}

export function isError(value: unknown): value is SheetError {
  return typeof value === "object" && value !== null && "error" in value;
}

const NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;

/** A number written by a person, like "12", "-3.5", "1e3" or "15%". Null when it is not one. */
export function parseNumber(text: string): number | null {
  const trimmed = text.trim();
  const percent = trimmed.endsWith("%");
  const body = percent ? trimmed.slice(0, -1).trimEnd() : trimmed;
  if (!NUMBER.test(body)) return null;
  const value = Number(body);
  if (!Number.isFinite(value)) return null;
  return percent ? value / 100 : value;
}

/** The value of a cell that is not a formula. A leading apostrophe keeps the rest as text. */
export function literalValue(input: string): Value {
  if (input === "") return null;
  if (input.startsWith("'")) return input.slice(1);
  const number = parseNumber(input);
  if (number !== null) return number;
  const upper = input.trim().toUpperCase();
  if (upper === "TRUE") return true;
  if (upper === "FALSE") return false;
  return input;
}

export function isFormula(input: string) {
  return input.startsWith("=") && input.length > 1;
}

/** Numbers with at most 12 significant digits, so 0.1 + 0.2 shows 0.3. */
export function formatNumber(value: number) {
  if (value === 0) return "0";
  const rounded = Number(value.toPrecision(12));
  const size = Math.abs(rounded);
  if (size >= 1e15 || size < 1e-9) {
    const [mantissa, exponent] = rounded.toExponential(11).split("e");
    const trimmed = mantissa!.replace(/\.?0+$/, "");
    const power = Number(exponent);
    return `${trimmed}E${power < 0 ? "-" : "+"}${String(Math.abs(power)).padStart(2, "0")}`;
  }
  const digits = Math.min(20, Math.max(0, 11 - Math.floor(Math.log10(size))));
  const fixed = rounded.toFixed(digits);
  return fixed.includes(".") ? fixed.replace(/\.?0+$/, "") : fixed;
}

/** The text a cell shows for its value. */
export function displayValue(value: Value) {
  if (value === null) return "";
  if (typeof value === "number") return formatNumber(value);
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  if (typeof value === "string") return value;
  return value.error;
}

export function toNumber(value: Value): number | SheetError {
  if (value === null) return 0;
  if (typeof value === "number") return value;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "string") {
    if (value.trim() === "") return 0;
    return parseNumber(value) ?? sheetError("#VALUE!");
  }
  return value;
}

export function toText(value: Value): string | SheetError {
  if (isError(value)) return value;
  return displayValue(value);
}

export function toBool(value: Value): boolean | SheetError {
  if (value === null) return false;
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") {
    const upper = value.trim().toUpperCase();
    if (upper === "TRUE") return true;
    if (upper === "FALSE") return false;
    return sheetError("#VALUE!");
  }
  return value;
}

// Sort order across types, like other spreadsheets: numbers, then text, then TRUE/FALSE.
function rank(value: number | string | boolean) {
  if (typeof value === "number") return 0;
  if (typeof value === "string") return 1;
  return 2;
}

/** -1, 0 or 1. Text compares without case. An empty cell counts as 0, "" or FALSE, like the other side. */
export function compareValues(
  left: number | string | boolean | null,
  right: number | string | boolean | null,
) {
  const a =
    left ??
    (typeof right === "string" ? "" : typeof right === "boolean" ? false : 0);
  const b =
    right ?? (typeof a === "string" ? "" : typeof a === "boolean" ? false : 0);
  if (rank(a) !== rank(b)) return Math.sign(rank(a) - rank(b));
  if (typeof a === "string" && typeof b === "string") {
    const x = a.toLowerCase();
    const y = b.toLowerCase();
    return x < y ? -1 : x > y ? 1 : 0;
  }
  const x = Number(a);
  const y = Number(b);
  return x < y ? -1 : x > y ? 1 : 0;
}
