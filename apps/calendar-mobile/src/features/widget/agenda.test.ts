import type { Agenda, Occurrence, VisibleCalendar } from "~/features/api/types";
import { describe, expect, it } from "vitest";
import { itemsByDay } from "~/features/views/items";
import { widgetProps, widgetTimeline } from "~/features/widget/agenda";

const calendar: VisibleCalendar = {
  id: "c1",
  name: "Work",
  color: "sky",
  ownerId: "u1",
  ownerName: "Mari",
  role: "owner",
  sharedWith: 0,
  listed: true,
  active: true,
  feed: false,
  feedUrl: null,
  feedSyncedAt: null,
  feedError: null,
};

function event(id: string, title: string, start: string, end: string) {
  const s = new Date(start);
  const e = new Date(end);
  return {
    id,
    calendarId: "c1",
    kind: "event",
    birthYearKnown: false,
    title,
    allDay: false,
    repeat: "none",
    repeatUntil: null,
    repeatEvery: 1,
    repeatWeekdays: [],
    repeatCount: null,
    location: "",
    notes: "",
    start: s,
    end: e,
    seriesStart: s,
    seriesEnd: e,
  } satisfies Occurrence;
}

const agenda: Agenda = {
  occurrences: [
    event("a", "Standup", "2026-12-07T07:30:00Z", "2026-12-07T07:45:00Z"),
    event("b", "Review", "2026-12-07T13:00:00Z", "2026-12-07T14:00:00Z"),
    event("c", "Dentist", "2026-12-08T08:00:00Z", "2026-12-08T09:00:00Z"),
  ],
  tasks: [
    {
      pageId: "p1",
      title: "Done thing",
      done: true,
      when: {
        date: "2026-12-07",
        time: null,
        endDate: null,
        endTime: null,
        remind: null,
      },
    },
  ],
  overdue: [],
  undated: [],
  today: "2026-12-07",
  holidays: [],
};

const days = itemsByDay(
  agenda,
  { calendars: [calendar], notesActive: true, holidaysActive: true },
  "2026-12-07",
  "2026-12-14",
  "UTC",
);

describe("widgetProps", () => {
  it("lists what is still ahead, grouped by day", () => {
    const props = widgetProps(days, new Date("2026-12-07T10:00:00Z"), "UTC");
    expect(props).toMatchObject({
      weekday: "Monday",
      date: "7",
      month: "December",
    });
    expect(props.rows.map((row) => `${row.day} ${row.title}`)).toEqual([
      "Today Review",
      "Tomorrow Dentist",
    ]);
    expect(props.rows[0]?.light).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe("widgetTimeline", () => {
  it("adds an entry when each event ends and at midnight", () => {
    const now = new Date("2026-12-07T06:00:00Z");
    const entries = widgetTimeline(days, now, "UTC");
    const times = entries.map((entry) => entry.date.toISOString());
    expect(times.slice(0, 4)).toEqual([
      "2026-12-07T06:00:00.000Z",
      "2026-12-07T07:45:00.000Z",
      "2026-12-07T14:00:00.000Z",
      "2026-12-08T00:00:00.000Z",
    ]);
    expect(entries[1]?.props.rows[0]?.title).toBe("Review");
    expect(entries[3]?.props.rows[0]).toMatchObject({
      day: "Today",
      title: "Dentist",
    });
  });
});
