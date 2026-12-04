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
    { id: "a", name: "Booking, page", ms: 2.5 * hour },
    { id: null, name: "No project", ms: 0.25 * hour },
  ],
  people: [],
  lines: [
    {
      date: "2026-11-02",
      person: "Mari",
      project: "Booking, page",
      description: '=HYPERLINK("x") "quote"',
      ms: hour,
    },
  ],
  totalMs: 2.75 * hour,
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

  it("names the file after the client and period", () => {
    expect(reportFileName(report, "pdf")).toBe(
      "hours-ratas-bikes-ou-2026-11-01-2026-11-30.pdf",
    );
  });
});
