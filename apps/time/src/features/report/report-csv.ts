import type { HoursReport } from "~/features/report/server/service";
import { decimalHours } from "~/features/clock/duration";
import { plainEuros } from "~/features/projects/money";

function cell(value: string) {
  // A leading = + - @ makes spreadsheets run the cell as a formula.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

function rows(lines: string[][]) {
  return `${lines.map((line) => line.map(cell).join(",")).join("\r\n")}\r\n`;
}

const money = (cents: number | null) =>
  cents === null ? "" : plainEuros(cents);

// Billed hours per project: the lines of an invoice. Rate and amount columns come when a client has a price.
export function summaryCsv(report: HoursReport) {
  if (report.totalAmount === null) {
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
    ["Project", "Hours", "Rate (EUR)", "Amount (EUR)"],
    ...report.projects.map((item) => [
      item.name,
      decimalHours(item.billedMs),
      money(item.hourlyRate),
      money(item.amount),
    ]),
    [
      "Total",
      decimalHours(report.totalBilledMs),
      "",
      money(report.totalAmount),
    ],
  ]);
}

// Every entry, for a client who wants the detail.
export function linesCsv(report: HoursReport) {
  const priced = report.totalAmount !== null;
  return rows([
    [
      "Date",
      "Person",
      "Project",
      "Description",
      "Hours",
      ...(priced ? ["Amount (EUR)"] : []),
    ],
    ...report.lines.map((line) => [
      line.date,
      line.person,
      line.project,
      line.description,
      decimalHours(line.billedMs),
      ...(priced ? [money(line.amount)] : []),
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
