// Spreadsheet files in and out: Excel (.xlsx), OpenDocument (.ods), CSV and TSV. CSV and TSV hold the
// shown values of one tab. The other formats hold every tab, formulas, bold and italic. Desktop
// Sheets (soroi-desktop `apps/soroi-sheets/src/formats`) reads and writes the same files.
import type { Value } from "~/features/formulas/values";
import {
  guessSeparator,
  parseDelimited,
  writeDelimited,
} from "~/features/csv/delimited";
import { cellKey } from "~/features/formulas/address";
import { createEvaluator } from "~/features/formulas/evaluate";
import {
  displayValue,
  isFormula,
  literalValue,
} from "~/features/formulas/values";
import { bookOf } from "~/features/workbooks/book";

export type FileCell = {
  row: number;
  col: number;
  input: string;
  bold?: boolean;
  italic?: boolean;
};
export type FileTab = { name: string; cells: FileCell[] };

export const FILE_FORMATS = ["xlsx", "ods", "csv", "tsv"] as const;
export type FileFormat = (typeof FILE_FORMATS)[number];

export const FORMAT_LABELS: Record<FileFormat, string> = {
  xlsx: "Excel (.xlsx)",
  ods: "OpenDocument (.ods)",
  csv: "CSV, this tab (.csv)",
  tsv: "TSV, this tab (.tsv)",
};

export const OPEN_ACCEPT =
  ".xlsx,.xlsm,.ods,.csv,.tsv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.oasis.opendocument.spreadsheet";

const MIME: Record<FileFormat, string> = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  csv: "text/csv;charset=utf-8",
  tsv: "text/tab-separated-values;charset=utf-8",
};

/** The format of a file name. Unknown endings read as CSV, like a bank export named .txt. */
export function formatOfName(name: string): FileFormat {
  const ext = name.toLowerCase().split(".").pop();
  if (ext === "xlsx" || ext === "xlsm") return "xlsx";
  if (ext === "ods") return "ods";
  if (ext === "tsv" || ext === "tab") return "tsv";
  return "csv";
}

/** Cell text from a file's text value. Text that would read as a number, a formula or TRUE/FALSE
 * gets the leading apostrophe that keeps it text. */
export function textInput(text: string) {
  if (text === "") return "";
  const plain =
    !text.startsWith("=") &&
    !text.startsWith("'") &&
    literalValue(text) === text;
  return plain ? text : `'${text}`;
}

export function numberInput(value: number) {
  return String(value);
}

/** "2026-12-07" (and " 13:30" with a time part) from a date serial (days since 1899-12-30). */
export function dateText(serial: number, withTime: boolean) {
  const days = Math.floor(serial);
  const date = new Date(Date.UTC(1899, 11, 30) + days * 86_400_000);
  const day = date.toISOString().slice(0, 10);
  const minutes = Math.round((serial - days) * 1440);
  if (!withTime || minutes <= 0) return day;
  const hh = String(Math.floor(minutes / 60)).padStart(2, "0");
  const mm = String(minutes % 60).padStart(2, "0");
  return `${day} ${hh}:${mm}`;
}

/** What a cell holds when written to a file: a formula with its cached value, or a plain value. */
export function contentOf(
  cell: FileCell,
  value: Value | undefined,
): { formula: string; value: Value } | { formula: null; value: Value } {
  if (isFormula(cell.input))
    return { formula: cell.input.slice(1), value: value ?? null };
  return { formula: null, value: literalValue(cell.input) };
}

/** The values of every tab, for the cached results other apps show before they recalculate. */
export function tabValues(tabs: FileTab[]) {
  const evaluator = createEvaluator(bookOf(tabs));
  return tabs.map((_, i) => evaluator.tabValues(i));
}

function delimited(
  tab: FileTab,
  values: Map<number, Value>,
  separator: "," | "\t",
) {
  if (tab.cells.length === 0) return "";
  const bottom = Math.max(...tab.cells.map((c) => c.row));
  const right = Math.max(...tab.cells.map((c) => c.col));
  const rows: string[][] = [];
  for (let row = 0; row <= bottom; row++) {
    const line: string[] = [];
    for (let col = 0; col <= right; col++)
      line.push(displayValue(values.get(cellKey(row, col)) ?? null));
    rows.push(line);
  }
  return `${writeDelimited(rows, separator)}\n`;
}

/** The file bytes of a workbook. CSV and TSV hold only `tab`. */
export async function exportBytes(
  tabs: FileTab[],
  tab: number,
  format: FileFormat,
): Promise<Uint8Array> {
  if (format === "xlsx")
    return (await import("~/features/files/xlsx")).writeXlsx(tabs);
  if (format === "ods")
    return (await import("~/features/files/ods")).writeOds(tabs);
  const values = createEvaluator(bookOf(tabs)).tabValues(tab);
  return new TextEncoder().encode(
    delimited(tabs[tab]!, values, format === "csv" ? "," : "\t"),
  );
}

/** Reads a file into tabs. CSV and TSV give one tab named after the file. */
export async function readSpreadsheet(
  name: string,
  bytes: Uint8Array,
): Promise<{ title: string; tabs: FileTab[] }> {
  const title = name.replace(/\.[^.]+$/, "").slice(0, 200) || "Imported";
  const format = formatOfName(name);
  let tabs: FileTab[];
  if (format === "xlsx")
    tabs = (await import("~/features/files/xlsx")).readXlsx(bytes);
  else if (format === "ods")
    tabs = (await import("~/features/files/ods")).readOds(bytes);
  else {
    const text = new TextDecoder().decode(bytes).replace(/^﻿/, "");
    const rows = parseDelimited(
      text,
      format === "tsv" ? "\t" : guessSeparator(text),
    );
    const cells = rows.flatMap((line, row) =>
      line.flatMap((input, col) => (input === "" ? [] : [{ row, col, input }])),
    );
    tabs = [{ name: title.slice(0, 80), cells }];
  }
  const used = new Set<string>();
  const named = tabs.slice(0, 50).map((tab) => {
    let name = tab.name.trim().slice(0, 80) || "Sheet1";
    for (let n = 2; used.has(name.toLowerCase()); n++)
      name = `${tab.name.trim().slice(0, 70)} ${n}`;
    used.add(name.toLowerCase());
    return { ...tab, name };
  });
  if (named.length === 0) throw new Error("The file has no sheets.");
  return { title, tabs: named };
}

export function downloadBytes(
  name: string,
  bytes: Uint8Array,
  format: FileFormat,
) {
  const url = URL.createObjectURL(
    new Blob([bytes as BlobPart], { type: MIME[format] }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}
