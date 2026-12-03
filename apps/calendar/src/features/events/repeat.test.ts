import { describe, expect, it } from "vitest";
import { occurrenceStarts } from "~/features/events/repeat";

const ZONE = "Europe/Tallinn";
const iso = (dates: Date[]) => dates.map((date) => date.toISOString());

describe("occurrenceStarts", () => {
  it("returns a single event only when it overlaps the range", () => {
    const event = {
      startsAt: new Date("2026-12-03T08:00:00Z"),
      endsAt: new Date("2026-12-03T09:00:00Z"),
      allDay: false,
      repeat: "none" as const,
      repeatUntil: null,
    };
    expect(
      occurrenceStarts(
        event,
        new Date("2026-12-03T08:30:00Z"),
        new Date("2026-12-04T00:00:00Z"),
        ZONE,
      ),
    ).toHaveLength(1);
    expect(
      occurrenceStarts(
        event,
        new Date("2026-12-03T09:00:00Z"),
        new Date("2026-12-04T00:00:00Z"),
        ZONE,
      ),
    ).toHaveLength(0);
  });

  it("keeps a weekly meeting on the same wall-clock time across the DST change", () => {
    // 09:00 in Tallinn is 06:00 UTC in summer and 07:00 UTC in winter. DST ends on 25 October 2026.
    const event = {
      startsAt: new Date("2026-10-15T06:00:00Z"),
      endsAt: new Date("2026-10-15T07:00:00Z"),
      allDay: false,
      repeat: "weekly" as const,
      repeatUntil: null,
    };
    const starts = occurrenceStarts(
      event,
      new Date("2026-10-20T00:00:00Z"),
      new Date("2026-11-03T00:00:00Z"),
      ZONE,
    );
    expect(iso(starts)).toEqual([
      "2026-10-22T06:00:00.000Z",
      "2026-10-29T07:00:00.000Z",
    ]);
  });

  it("brings a monthly event on the 31st back on the 31st after a short month", () => {
    const event = {
      startsAt: new Date("2027-01-31T00:00:00Z"),
      endsAt: new Date("2027-02-01T00:00:00Z"),
      allDay: true,
      repeat: "monthly" as const,
      repeatUntil: null,
    };
    const starts = occurrenceStarts(
      event,
      new Date("2027-02-01T00:00:00Z"),
      new Date("2027-04-01T00:00:00Z"),
      ZONE,
    );
    expect(iso(starts)).toEqual([
      "2027-02-28T00:00:00.000Z",
      "2027-03-31T00:00:00.000Z",
    ]);
  });

  it("stops after the repeat-until day", () => {
    const event = {
      startsAt: new Date("2026-11-30T07:30:00Z"),
      endsAt: new Date("2026-11-30T07:45:00Z"),
      allDay: false,
      repeat: "daily" as const,
      repeatUntil: "2026-12-02",
    };
    const starts = occurrenceStarts(
      event,
      new Date("2026-11-29T00:00:00Z"),
      new Date("2026-12-07T00:00:00Z"),
      ZONE,
    );
    expect(starts).toHaveLength(3);
  });

  it("jumps ahead for an old daily event instead of walking from its first day", () => {
    const event = {
      startsAt: new Date("2000-01-01T07:00:00Z"),
      endsAt: new Date("2000-01-01T08:00:00Z"),
      allDay: false,
      repeat: "daily" as const,
      repeatUntil: null,
    };
    const starts = occurrenceStarts(
      event,
      new Date("2026-12-01T00:00:00Z"),
      new Date("2026-12-08T00:00:00Z"),
      "UTC",
    );
    expect(starts).toHaveLength(7);
  });
});
