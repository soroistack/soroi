import type { MediaItem } from "~/features/api/types";
import { describe, expect, it } from "vitest";
import { dayLabel, durationLabel, fullLabel } from "~/features/library/dates";
import { gridOrder, gridRows } from "~/features/library/rows";

function item(id: string, takenAt: string, place: string | null = null) {
  return {
    id,
    kind: "photo",
    width: 4,
    height: 3,
    durationMs: null,
    takenAt,
    favorite: false,
    hasThumb: true,
    fileName: `${id}.jpg`,
    place,
  } satisfies MediaItem;
}

describe("dayLabel", () => {
  it("names near days and adds the year of other years", () => {
    expect(dayLabel("2026-12-11", "2026-12-11")).toBe("Today");
    expect(dayLabel("2026-12-10", "2026-12-11")).toBe("Yesterday");
    expect(dayLabel("2026-12-08", "2026-12-11")).toBe("Tue, 8 Dec");
    expect(dayLabel("2025-01-01", "2026-12-11")).toBe("Wed, 1 Jan 2025");
  });

  it("formats the viewer's date and a video's length", () => {
    expect(fullLabel("2026-12-08 14:05:09")).toBe("Tue, 8 Dec 2026, 14:05");
    expect(durationLabel(65_400)).toBe("1:05");
  });
});

describe("gridRows", () => {
  const items = [
    item("c", "2026-12-11 18:00:00", "Tallinn"),
    item("b", "2026-12-11 09:00:00", "Tallinn"),
    item("a", "2026-12-11 08:00:00"),
    item("z", "2026-12-01 10:00:00"),
  ];

  it("puts a heading on each day and runs the day forward", () => {
    const rows = gridRows(items, 2, "2026-12-11");
    expect(rows.map((row) => row.type)).toEqual([
      "day",
      "tiles",
      "tiles",
      "day",
      "tiles",
    ]);
    expect(rows[0]).toMatchObject({ label: "Today", place: "Tallinn" });
    expect(gridOrder(rows).map((row) => row.id)).toEqual(["a", "b", "c", "z"]);
  });

  it("keeps the order without headings", () => {
    const rows = gridRows(items, 3, "2026-12-11", false);
    expect(rows).toHaveLength(2);
    expect(gridOrder(rows).map((row) => row.id)).toEqual(["c", "b", "a", "z"]);
  });
});
