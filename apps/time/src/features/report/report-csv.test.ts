import type { HoursReport } from "~/features/report/server/service";
import { describe, expect, it } from "vitest";
import {
  linesCsv,
  reportFileName,
  summaryCsv,
} from "~/features/report/report-csv";

const hour = 3600_000;
const report: HoursReport = {
  client: { id: "c", name: "Ratas Bikes OÜ" },
  from: "2026-11-01",
  to: "2026-11-30",
  projects: [
    {
      id: "a",
      name: "Booking, page",
      ms: 2.5 * hour,
      hourlyRate: null,
      amount: null,
    },
    {
      id: null,
      name: "No project",
      ms: 0.25 * hour,
      hourlyRate: null,
      amount: null,
    },
  ],
  people: [],
  lines: [
    {
      date: "2026-11-02",
      person: "Mari",
      project: "Booking, page",
      description: '=HYPERLINK("x") "quote"',
      ms: hour,
      amount: null,
    },
  ],
  totalMs: 2.75 * hour,
  totalAmount: null,
  running: 0,
  locked: false,
};

describe("report csv", () => {
  it("gives hours per project with a total", () => {
    expect(summaryCsv(report)).toBe(
      'Project,Hours\r\n"Booking, page",2.50\r\nNo project,0.25\r\nTotal,2.75\r\n',
    );
  });

  it("keeps spreadsheet formulas out of the detail", () => {
    expect(linesCsv(report).split("\r\n")[1]).toBe(
      `2026-11-02,Mari,"Booking, page","'=HYPERLINK(""x"") ""quote""",1.00`,
    );
  });

  it("adds rate and amount when a client has a price", () => {
    const priced: HoursReport = {
      ...report,
      projects: [
        { ...report.projects[0]!, hourlyRate: 8550, amount: 21375 },
        report.projects[1]!,
      ],
      lines: [{ ...report.lines[0]!, amount: 8550 }],
      totalAmount: 21375,
    };
    expect(summaryCsv(priced)).toBe(
      'Project,Hours,Rate (EUR),Amount (EUR)\r\n"Booking, page",2.50,85.50,213.75\r\nNo project,0.25,,\r\nTotal,2.75,,213.75\r\n',
    );
    expect(linesCsv(priced).split("\r\n")[0]).toBe(
      "Date,Person,Project,Description,Hours,Amount (EUR)",
    );
    expect(linesCsv(priced).split("\r\n")[1]?.endsWith(",1.00,85.50")).toBe(
      true,
    );
  });

  it("names the file after the client and period", () => {
    expect(reportFileName(report, "pdf")).toBe(
      "hours-ratas-bikes-ou-2026-11-01-2026-11-30.pdf",
    );
  });
});
