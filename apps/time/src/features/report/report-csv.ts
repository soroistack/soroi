import type { HoursReport } from "~/features/report/server/service";
import { decimalHours } from "~/features/clock/duration";

function cell(value: string) {
  // A leading = + - @ makes spreadsheets run the cell as a formula.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

function rows(lines: string[][]) {
  return `${lines.map((line) => line.map(cell).join(",")).join("\r\n")}\r\n`;
}

// Hours per project: the lines of an invoice.
export function summaryCsv(report: HoursReport) {
  return rows([
    ["Project", "Hours"],
    ...report.projects.map((item) => [item.name, decimalHours(item.ms)]),
    ["Total", decimalHours(report.totalMs)],
  ]);
}

// Every entry, for a client who wants the detail.
export function linesCsv(report: HoursReport) {
  return rows([
    ["Date", "Person", "Project", "Description", "Hours"],
    ...report.lines.map((line) => [
      line.date,
      line.person,
      line.project,
      line.description,
      decimalHours(line.ms),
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
