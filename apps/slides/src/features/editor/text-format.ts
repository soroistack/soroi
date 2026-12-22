import type { ChartSpec } from "~/features/decks/deck";

// The editor shows lists and tables as plain text: one item per line, cells split by "|".

export const linesToText = (items: string[]) => items.join("\n");

export const textToLines = (text: string) =>
  text
    .split("\n")
    .map((item) => item.trim())
    .filter(Boolean);

export const rowsToText = (rows: string[][]) =>
  rows.map((row) => row.join(" | ")).join("\n");

export const textToRows = (text: string) =>
  textToLines(text).map((row) => row.split("|").map((cell) => cell.trim()));

/** Reads "1 240", "18.6", "-3" and "1,5" as numbers. Anything else is 0. */
export function readNumber(text: string) {
  const clean = text.replace(/[\s ]/g, "").replace(",", ".");
  const value = Number.parseFloat(clean);
  return Number.isFinite(value) ? value : 0;
}

/**
 * First line: "| series | series". Then one line per label: "label | value | value".
 * One series without a name needs no first line.
 */
export function chartToText(chart: Pick<ChartSpec, "labels" | "series">) {
  const plain = chart.series.length === 1 && !chart.series[0]?.name;
  const head = `| ${chart.series.map((series) => series.name).join(" | ")}`;
  const rows = chart.labels.map((label, at) =>
    [
      label,
      ...chart.series.map((series) => String(series.values[at] ?? 0)),
    ].join(" | "),
  );
  return (plain ? rows : [head, ...rows]).join("\n");
}

export function textToChart(
  text: string,
): Pick<ChartSpec, "labels" | "series"> {
  const [head = "", ...rows] = text.split("\n").filter((row) => row.trim());
  const names = head.trim().startsWith("|")
    ? head
        .trim()
        .slice(1)
        .split("|")
        .map((name) => name.trim())
    : [];
  const body = head.trim().startsWith("|") ? rows : [head, ...rows];
  const cells = body.map((row) => row.split("|").map((cell) => cell.trim()));
  const count = Math.max(
    1,
    names.length,
    ...cells.map((row) => row.length - 1),
  );
  return {
    labels: cells.map((row) => row[0] ?? ""),
    series: Array.from({ length: count }, (_, at) => ({
      name: names[at] ?? "",
      values: cells.map((row) => readNumber(row[at + 1] ?? "")),
    })),
  };
}
