import type { HoursReport } from "~/features/report/server/service";
import { decimalHours } from "~/features/clock/duration";
import { plainAmount } from "~/features/projects/money";

function cell(value: string) {
  // A leading = + - @ makes spreadsheets run the cell as a formula.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

function rows(lines: string[][]) {
  return `${lines.map((line) => line.map(cell).join(",")).join("\r\n")}\r\n`;
}

const money = (cents: number | null) =>
  cents === null ? "" : plainAmount(cents);

// Billed hours per project: the lines of an invoice. Price columns come when a client has a rate.
// Each currency gets its own total row.
export function summaryCsv(report: HoursReport) {
  if (!report.totals.length) {
    return rows([
      ["Project", "Hours"],
      ...report.projects.map((item) => [
        item.name,
        decimalHours(item.billedMs),
      ]),
      ["Total", decimalHours(report.totalBilledMs)],
    ]);
  }
  return rows([
    ["Project", "Hours", "Rate", "Amount", "Currency"],
    ...report.projects.map((item) => [
      item.name,
      decimalHours(item.billedMs),
      money(item.hourlyRate),
      money(item.amount),
      item.currency ?? "",
    ]),
    ...report.totals.map((total, index) => [
      "Total",
      index === 0 ? decimalHours(report.totalBilledMs) : "",
      "",
      money(total.amount),
      total.currency,
    ]),
  ]);
}

// Every entry, for a client who wants the detail.
export function linesCsv(report: HoursReport) {
  const priced = report.totals.length > 0;
  return rows([
    [
      "Date",
      "Person",
      "Project",
      "Description",
      "Hours",
      ...(priced ? ["Amount", "Currency"] : []),
    ],
    ...report.lines.map((line) => [
      line.date,
      line.person,
      line.project,
      line.description,
      decimalHours(line.billedMs),
      ...(priced ? [money(line.amount), line.currency ?? ""] : []),
    ]),
  ]);
}

export function reportFileName(report: HoursReport, extension: string) {
  const name = report.client.name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `hours-${name || "client"}-${report.from}-${report.to}.${extension}`;
}
