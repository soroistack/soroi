import { describe, expect, it } from "vitest";
import { jobsWithRuns } from "~/features/admin/server/job-runs";

const now = new Date("2026-10-30T12:00:00Z");
const minutesAgo = (minutes: number) =>
  new Date(now.getTime() - minutes * 60_000);

describe("jobsWithRuns", () => {
  const jobs = [
    { name: "fast", intervalMs: 60_000 },
    { name: "hourly", intervalMs: 3_600_000 },
    { name: "never-ran", intervalMs: 60_000 },
  ];

  it("marks jobs overdue after two intervals and a minute", () => {
    const result = jobsWithRuns(
      jobs,
      [
        {
          name: "fast",
          lastFinishedAt: minutesAgo(4),
          lastDurationMs: 20,
          lastOk: true,
          lastFailedAt: null,
        },
        {
          name: "hourly",
          lastFinishedAt: minutesAgo(90),
          lastDurationMs: 2000,
          lastOk: false,
          lastFailedAt: minutesAgo(90),
        },
      ],
      now,
    );
    expect(result.map((job) => [job.name, job.overdue, job.lastOk])).toEqual([
      ["fast", true, true],
      ["hourly", false, false],
      ["never-ran", false, null],
    ]);
  });
});
