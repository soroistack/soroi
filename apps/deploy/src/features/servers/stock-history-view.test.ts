import { describe, expect, it } from "vitest";
import { createFormat } from "~/features/i18n/format";
import { createTranslator } from "~/features/i18n/translator";
import {
  dayLabels,
  formatMinutes,
  midnightFractions,
  spellLabel,
  stockHistoryLine,
  stockHistorySummary,
  timelineSegments,
  untrackedFraction,
} from "~/features/servers/stock-history-view";

// Saturday 21 Nov 2026, 12:00 UTC.
const now = new Date(Date.UTC(2026, 10, 21, 12, 0));
const DAY = 86_400_000;
const ago = (ms: number) => new Date(now.getTime() - ms);
const at = (day: number, hour: number, minute: number) =>
  new Date(Date.UTC(2026, 10, day, hour, minute));

const en = createTranslator("en");
const enFormat = createFormat("en");

describe("timelineSegments", () => {
  it("places spells as fractions of the 7-day window", () => {
    const segments = timelineSegments(
      [{ startedAt: ago(3.5 * DAY), endedAt: ago(3.5 * DAY - DAY * 0.7) }],
      now,
    );
    expect(segments).toHaveLength(1);
    expect(segments[0]?.start).toBeCloseTo(0.5);
    expect(segments[0]?.end).toBeCloseTo(0.6);
  });

  it("clips a spell that started before the window", () => {
    const [segment] = timelineSegments(
      [{ startedAt: ago(9 * DAY), endedAt: ago(6 * DAY) }],
      now,
    );
    expect(segment?.start).toBe(0);
    expect(segment?.end).toBeCloseTo(1 / 7);
  });

  it("runs an open spell to now", () => {
    const [segment] = timelineSegments(
      [{ startedAt: ago(DAY), endedAt: null }],
      now,
    );
    expect(segment?.end).toBe(1);
  });

  it("drops spells that ended before the window", () => {
    expect(
      timelineSegments(
        [{ startedAt: ago(9 * DAY), endedAt: ago(8 * DAY) }],
        now,
      ),
    ).toEqual([]);
  });

  it("widens a short spell to the minimum width, sorted by start", () => {
    const segments = timelineSegments(
      [
        { startedAt: ago(2 * 60_000), endedAt: null },
        { startedAt: ago(5 * DAY), endedAt: ago(5 * DAY - 120_000) },
      ],
      now,
      0.01,
    );
    const [first] = segments;
    expect((first?.end ?? 0) - (first?.start ?? 0)).toBeCloseTo(0.01);
    expect(segments[1]).toEqual({ start: 0.99, end: 1 });
  });
});

describe("untrackedFraction", () => {
  it("covers the part of the window before tracking began", () => {
    expect(untrackedFraction(ago(3.5 * DAY), now)).toBeCloseTo(0.5);
    expect(untrackedFraction(ago(30 * DAY), now)).toBe(0);
    expect(untrackedFraction(null, now)).toBe(1);
  });
});

describe("stockHistorySummary", () => {
  it("counts spells, totals clipped minutes and finds the last one", () => {
    const last = { startedAt: ago(60 * 60_000), endedAt: ago(50 * 60_000) };
    const summary = stockHistorySummary(
      [
        last,
        {
          startedAt: ago(7 * DAY + 30 * 60_000),
          endedAt: ago(7 * DAY - 20 * 60_000),
        },
      ],
      now,
    );
    expect(summary).toEqual({ count: 2, minutesInStock: 30, last });
  });

  it("is empty without spells", () => {
    expect(stockHistorySummary([], now)).toEqual({
      count: 0,
      minutesInStock: 0,
      last: null,
    });
  });
});

describe("day ticks", () => {
  it("puts a tick at each UTC midnight inside the window", () => {
    const ticks = midnightFractions(now);
    expect(ticks).toHaveLength(7);
    expect(ticks[0]).toBeCloseTo(0.5 / 7);
  });

  it("labels each day that fills enough of the bar", () => {
    const labels = (time: Date) => dayLabels(time).map((entry) => entry.label);
    expect(labels(at(21, 20, 0))).toEqual([
      "Sun",
      "Mon",
      "Tue",
      "Wed",
      "Thu",
      "Fri",
      "Sat",
    ]);
    expect(labels(at(21, 4, 0))).toEqual([
      "Sat",
      "Sun",
      "Mon",
      "Tue",
      "Wed",
      "Thu",
      "Fri",
    ]);
    expect(labels(now)).toHaveLength(8);
  });
});

describe("formatMinutes", () => {
  it("reads as minutes, hours or days", () => {
    expect(formatMinutes(en, 10)).toBe("10 min");
    expect(formatMinutes(en, 60)).toBe("1 h");
    expect(formatMinutes(en, 95)).toBe("1 h 35 min");
    expect(formatMinutes(en, 1500)).toBe("1 d 1 h");
    expect(formatMinutes(en, 2880)).toBe("2 d");
  });
});

describe("spellLabel", () => {
  it("shows a closed spell with its day, times and length in UTC", () => {
    expect(
      spellLabel(
        en,
        enFormat,
        { startedAt: at(20, 13, 1), endedAt: at(20, 13, 11) },
        now,
      ),
    ).toBe("20 Nov 13:01–13:11 · 10 min");
  });

  it("names the end day when a spell crosses midnight", () => {
    expect(
      spellLabel(
        en,
        enFormat,
        { startedAt: at(19, 23, 50), endedAt: at(20, 0, 20) },
        now,
      ),
    ).toBe("19 Nov 23:50–20 Nov 00:20 · 30 min");
  });

  it("shows an open spell as in stock now", () => {
    expect(
      spellLabel(
        en,
        enFormat,
        { startedAt: at(21, 11, 1), endedAt: null },
        now,
      ),
    ).toBe("since 11:01 · in stock now");
    expect(
      spellLabel(en, enFormat, { startedAt: at(20, 9, 0), endedAt: null }, now),
    ).toBe("since 20 Nov 09:00 · in stock now");
  });
});

describe("stockHistoryLine", () => {
  const base = {
    trackedSince: ago(30 * DAY),
    availableNow: false,
    lastSeenAt: null,
    spells: [],
  };

  it("sums up the spells", () => {
    expect(
      stockHistoryLine(
        en,
        enFormat,
        {
          ...base,
          spells: [
            { startedAt: at(20, 13, 1), endedAt: at(20, 13, 11) },
            { startedAt: at(18, 8, 0), endedAt: at(18, 9, 0) },
          ],
        },
        now,
      ),
    ).toBe(
      "In stock twice in the last 7 days, 1 h 10 min in total. Last: 20 Nov 13:01–13:11 · 10 min.",
    );
  });

  it("says when tracking started inside the window", () => {
    expect(
      stockHistoryLine(
        en,
        enFormat,
        {
          ...base,
          trackedSince: at(20, 10, 0),
          spells: [{ startedAt: at(21, 11, 1), endedAt: null }],
        },
        now,
      ),
    ).toBe(
      "In stock once in the last 7 days, 59 min in total. Last: since 11:01 · in stock now. Tracking since 20 Nov.",
    );
  });

  it("falls back to the last sighting or the tracking start", () => {
    expect(
      stockHistoryLine(en, enFormat, { ...base, lastSeenAt: at(1, 9, 0) }, now),
    ).toBe("Not in stock in the last 7 days. Last seen 1 Nov.");
    expect(stockHistoryLine(en, enFormat, base, now)).toBe(
      "Not seen in stock since 22 Oct.",
    );
    expect(
      stockHistoryLine(en, enFormat, { ...base, trackedSince: null }, now),
    ).toBe("No stock history yet.");
  });
});
