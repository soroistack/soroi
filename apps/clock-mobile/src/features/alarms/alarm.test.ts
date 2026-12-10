import type { Alarm } from "~/features/alarms/alarm";
import { describe, expect, it } from "vitest";
import {
  firstRing,
  nextRing,
  repeatLabel,
  untilLabel,
} from "~/features/alarms/alarm";

// 2026-12-10 is a Thursday.
const thursday = new Date(2026, 11, 10, 8, 0);

function alarm(part: Partial<Alarm>): Alarm {
  return {
    id: "a",
    hour: 7,
    minute: 0,
    days: [],
    label: "",
    sound: "default",
    snoozeMinutes: 9,
    enabled: true,
    ...part,
  };
}

describe("nextRing", () => {
  it("rings later today when the time is still ahead", () => {
    expect(nextRing({ hour: 9, minute: 30, days: [] }, thursday)).toEqual(
      new Date(2026, 11, 10, 9, 30),
    );
  });

  it("rings tomorrow when the time has passed", () => {
    expect(nextRing({ hour: 7, minute: 0, days: [] }, thursday)).toEqual(
      new Date(2026, 11, 11, 7, 0),
    );
  });

  it("never rings at the current minute", () => {
    expect(nextRing({ hour: 8, minute: 0, days: [] }, thursday)).toEqual(
      new Date(2026, 11, 11, 8, 0),
    );
  });

  it("skips to the next picked weekday", () => {
    // Monday and Wednesday, from a Thursday: next Monday.
    expect(nextRing({ hour: 7, minute: 0, days: [1, 3] }, thursday)).toEqual(
      new Date(2026, 11, 14, 7, 0),
    );
  });

  it("rings a week later when today is the only day and the time has passed", () => {
    expect(nextRing({ hour: 7, minute: 0, days: [4] }, thursday)).toEqual(
      new Date(2026, 11, 17, 7, 0),
    );
  });

  it("counts Sunday as day 7", () => {
    expect(nextRing({ hour: 10, minute: 0, days: [7] }, thursday)).toEqual(
      new Date(2026, 11, 13, 10, 0),
    );
  });
});

describe("repeatLabel", () => {
  it("names common sets", () => {
    expect(repeatLabel([])).toBe("Once");
    expect(repeatLabel([1, 2, 3, 4, 5, 6, 7])).toBe("Every day");
    expect(repeatLabel([5, 4, 3, 2, 1])).toBe("Weekdays");
    expect(repeatLabel([7, 6])).toBe("Weekends");
    expect(repeatLabel([5, 1, 3])).toBe("Mo, We, Fr");
  });
});

describe("untilLabel", () => {
  it("rounds up to the minute", () => {
    const now = new Date(2026, 11, 10, 8, 0, 30);
    expect(untilLabel(new Date(2026, 11, 10, 8, 1), now)).toBe("in 1 min");
    expect(untilLabel(new Date(2026, 11, 10, 15, 5), now)).toBe("in 7 h 5 min");
    expect(untilLabel(new Date(2026, 11, 10, 10, 0, 30), now)).toBe("in 2 h");
    expect(untilLabel(new Date(2026, 11, 13, 8, 0), now)).toBe("in 3 days");
  });
});

describe("firstRing", () => {
  it("picks the soonest enabled alarm", () => {
    const first = firstRing(
      [
        alarm({ id: "off", hour: 8, minute: 30, enabled: false }),
        alarm({ id: "tomorrow", hour: 6, minute: 0 }),
        alarm({ id: "today", hour: 22, minute: 0 }),
      ],
      thursday,
    );
    expect(first?.alarm.id).toBe("today");
  });
});
