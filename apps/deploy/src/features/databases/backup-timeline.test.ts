import { describe, expect, it } from "vitest";
import {
  backupForTime,
  clampToWindow,
  dayTicks,
  formatMoment,
  fractionOf,
  restoreNameFor,
  restoreTargetOf,
  timeAtFraction,
  timelineSpan,
} from "~/features/databases/backup-timeline";

const backups = [
  {
    label: "20261020-010000F",
    type: "full" as const,
    startedAt: "2026-10-20T01:00:00.000Z",
    stoppedAt: "2026-10-20T01:10:00.000Z",
    error: false,
  },
  {
    label: "20261020-010000F_20261021-010000D",
    type: "diff" as const,
    startedAt: "2026-10-21T01:00:00.000Z",
    stoppedAt: "2026-10-21T01:05:00.000Z",
    error: false,
  },
  {
    label: "20261020-010000F_20261022-010000D",
    type: "diff" as const,
    startedAt: "2026-10-22T01:00:00.000Z",
    stoppedAt: "2026-10-22T01:05:00.000Z",
    error: true,
  },
];

const window = {
  earliest: "2026-10-20T01:10:00.000Z",
  latest: "2026-10-23T12:00:00.000Z",
};

describe("clampToWindow", () => {
  it("keeps times inside the window", () => {
    const inside = Date.parse("2026-10-21T12:00:00Z");
    expect(clampToWindow(inside, window)).toBe(inside);
  });

  it("moves earlier and later times to the window's edges", () => {
    expect(clampToWindow(Date.parse("2026-10-01T00:00:00Z"), window)).toBe(
      Date.parse(window.earliest),
    );
    expect(clampToWindow(Date.parse("2026-11-01T00:00:00Z"), window)).toBe(
      Date.parse(window.latest),
    );
  });
});

describe("backupForTime", () => {
  it("picks the newest backup that ended before the time", () => {
    expect(
      backupForTime(backups, Date.parse("2026-10-21T08:00:00Z"))?.label,
    ).toBe("20261020-010000F_20261021-010000D");
  });

  it("counts a backup that ended exactly at the time", () => {
    expect(
      backupForTime(backups, Date.parse("2026-10-20T01:10:00Z"))?.label,
    ).toBe("20261020-010000F");
  });

  it("skips failed backups", () => {
    expect(
      backupForTime(backups, Date.parse("2026-10-23T00:00:00Z"))?.label,
    ).toBe("20261020-010000F_20261021-010000D");
  });

  it("returns null before the first backup", () => {
    expect(backupForTime(backups, Date.parse("2026-10-19T00:00:00Z"))).toBe(
      null,
    );
  });
});

describe("timelineSpan", () => {
  it("covers every backup and the window", () => {
    expect(timelineSpan(backups, window)).toEqual({
      start: Date.parse("2026-10-20T01:00:00Z"),
      end: Date.parse(window.latest),
    });
  });

  it("is null with nothing to show", () => {
    expect(timelineSpan([], null)).toBe(null);
  });

  it("widens a single moment into a visible span", () => {
    const span = timelineSpan([], {
      earliest: window.earliest,
      latest: window.earliest,
    });
    expect(span && span.end - span.start).toBe(86_400_000);
  });
});

describe("fractions", () => {
  const span = { start: 1000, end: 2000 };

  it("maps times to the bar and back", () => {
    expect(fractionOf(1250, span)).toBe(0.25);
    expect(timeAtFraction(0.25, span)).toBe(1250);
  });

  it("clamps outside the bar", () => {
    expect(fractionOf(0, span)).toBe(0);
    expect(fractionOf(5000, span)).toBe(1);
    expect(timeAtFraction(-1, span)).toBe(1000);
    expect(timeAtFraction(2, span)).toBe(2000);
  });
});

describe("dayTicks", () => {
  it("puts a tick on each UTC midnight", () => {
    const ticks = dayTicks({
      start: Date.parse("2026-10-20T01:00:00Z"),
      end: Date.parse("2026-10-23T12:00:00Z"),
    });
    expect(ticks.map((tick) => new Date(tick).toISOString())).toEqual([
      "2026-10-21T00:00:00.000Z",
      "2026-10-22T00:00:00.000Z",
      "2026-10-23T00:00:00.000Z",
    ]);
  });

  it("skips days on long spans", () => {
    const ticks = dayTicks({
      start: Date.parse("2026-10-01T00:00:00Z"),
      end: Date.parse("2026-10-31T00:00:00Z"),
    });
    expect(ticks.length).toBeLessThanOrEqual(8);
  });
});

describe("restoreTargetOf", () => {
  it("sends a time or a backup label, never both", () => {
    expect(
      restoreTargetOf({
        kind: "time",
        time: Date.parse("2026-10-21T08:00:00Z"),
      }),
    ).toEqual({ targetTime: "2026-10-21T08:00:00.000Z" });
    expect(restoreTargetOf({ kind: "backup", label: "x" })).toEqual({
      backupLabel: "x",
    });
  });
});

describe("restoreNameFor", () => {
  it("adds -restore and counts up when taken", () => {
    expect(restoreNameFor("main", ["main"])).toBe("main-restore");
    expect(restoreNameFor("main", ["main", "main-restore"])).toBe(
      "main-restore-2",
    );
  });

  it("stays within 40 characters", () => {
    const name = restoreNameFor("a".repeat(40), []);
    expect(name.length).toBeLessThanOrEqual(40);
    expect(name.endsWith("-restore")).toBe(true);
  });
});

describe("formatMoment", () => {
  it("shows the time in UTC", () => {
    expect(formatMoment("2026-10-28T14:05:00Z")).toBe("Oct 28, 14:05 UTC");
  });
});
