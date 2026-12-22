import type { Agenda, Occurrence, VisibleCalendar } from "~/features/api/types";
import { describe, expect, it } from "vitest";
import { itemsByDay, titleOf } from "~/features/views/items";

const calendar: VisibleCalendar = {
  id: "c1",
  name: "Personal",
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

function occurrence(changes: Partial<Occurrence>): Occurrence {
  const start = changes.start ?? new Date("2026-12-03T09:00:00Z");
  const end = changes.end ?? new Date("2026-12-03T10:00:00Z");
  return {
    id: "e1",
    calendarId: "c1",
    kind: "event",
    birthYearKnown: false,
    title: "Standup",
    allDay: false,
    repeat: "none",
    repeatUntil: null,
    repeatEvery: 1,
    repeatWeekdays: [],
    repeatCount: null,
    location: "",
    notes: "",
    seriesStart: start,
    seriesEnd: end,
    ...changes,
    start,
    end,
  };
}

const empty: Agenda = {
  occurrences: [],
  tasks: [],
  overdue: [],
  undated: [],
  today: "2026-12-05",
  holidays: [],
};
const shown = {
  calendars: [calendar],
  notesActive: true,
  holidaysActive: true,
};

describe("itemsByDay", () => {
  it("puts a timed event on its day in the phone's zone", () => {
    const days = itemsByDay(
      { ...empty, occurrences: [occurrence({})] },
      shown,
      "2026-12-01",
      "2026-12-08",
      "Europe/Tallinn",
    );
    const items = days.get("2026-12-03") ?? [];
    expect(items.map(titleOf)).toEqual(["Standup"]);
    expect(items[0]).toMatchObject({ time: "11:00–12:00" });
  });

  it("spreads a whole-day event over its days, end exclusive", () => {
    const trip = occurrence({
      title: "Trip",
      allDay: true,
      start: new Date("2026-12-04T00:00:00Z"),
      end: new Date("2026-12-07T00:00:00Z"),
    });
    const days = itemsByDay(
      { ...empty, occurrences: [trip] },
      shown,
      "2026-12-01",
      "2026-12-08",
      "UTC",
    );
    const with_ = [...days].filter(([, items]) => items.length);
    expect(with_.map(([day]) => day)).toEqual([
      "2026-12-04",
      "2026-12-05",
      "2026-12-06",
    ]);
  });

  it("labels a night event from and until", () => {
    const night = occurrence({
      start: new Date("2026-12-03T22:00:00Z"),
      end: new Date("2026-12-04T02:00:00Z"),
    });
    const days = itemsByDay(
      { ...empty, occurrences: [night] },
      shown,
      "2026-12-01",
      "2026-12-08",
      "UTC",
    );
    expect(days.get("2026-12-03")?.[0]).toMatchObject({ time: "from 22:00" });
    expect(days.get("2026-12-04")?.[0]).toMatchObject({ time: "until 02:00" });
  });

  it("hides inactive calendars, Notes pages and holidays when they are off", () => {
    const agenda: Agenda = {
      occurrences: [occurrence({})],
      tasks: [
        {
          pageId: "p1",
          title: "Send invoice",
          done: false,
          when: {
            date: "2026-12-03",
            time: null,
            endDate: null,
            endTime: null,
            remind: null,
          },
        },
      ],
      overdue: [],
      undated: [],
      today: "2026-12-05",
      holidays: [{ date: "2026-12-03", name: "Test day", localName: "Test" }],
    };
    const on = itemsByDay(agenda, shown, "2026-12-01", "2026-12-08", "UTC");
    expect(on.get("2026-12-03")?.map(titleOf)).toEqual([
      "Test day",
      "Send invoice",
      "Standup",
    ]);
    const off = itemsByDay(
      agenda,
      {
        calendars: [{ ...calendar, active: false }],
        notesActive: false,
        holidaysActive: false,
      },
      "2026-12-01",
      "2026-12-08",
      "UTC",
    );
    expect(off.get("2026-12-03")).toEqual([]);
  });

  it("keeps only the days of the range", () => {
    const long = occurrence({
      allDay: true,
      start: new Date("2026-11-20T00:00:00Z"),
      end: new Date("2026-12-20T00:00:00Z"),
    });
    const days = itemsByDay(
      { ...empty, occurrences: [long] },
      shown,
      "2026-12-01",
      "2026-12-03",
      "UTC",
    );
    expect([...days.keys()]).toEqual(["2026-12-01", "2026-12-02"]);
    expect(days.get("2026-12-02")?.length).toBe(1);
  });

  it("moves an open task past its due day to today", () => {
    const task = {
      pageId: "p2",
      title: "Pay rent",
      done: false,
      when: {
        date: "2026-12-02",
        time: "10:00",
        endDate: null,
        endTime: null,
        remind: null,
      },
    };
    const days = itemsByDay(
      { ...empty, tasks: [task], overdue: [task] },
      shown,
      "2026-12-01",
      "2026-12-08",
      "UTC",
    );
    expect(days.get("2026-12-02")).toEqual([]);
    expect(days.get("2026-12-05")).toMatchObject([
      { type: "task", time: null, lateSince: "2026-12-02", task },
    ]);
  });

  it("shows an open task without a date on today, before the events", () => {
    const party = occurrence({
      title: "Party",
      allDay: true,
      start: new Date("2026-12-05T00:00:00Z"),
      end: new Date("2026-12-06T00:00:00Z"),
    });
    const days = itemsByDay(
      {
        ...empty,
        occurrences: [party],
        undated: [{ pageId: "p3", title: "Water plants" }],
      },
      shown,
      "2026-12-01",
      "2026-12-08",
      "UTC",
    );
    expect(days.get("2026-12-05")?.map(titleOf)).toEqual([
      "Water plants",
      "Party",
    ]);
  });
});
