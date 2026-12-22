import type {
  Agenda,
  Holiday,
  NotesTask,
  Occurrence,
  VisibleCalendar,
} from "~/features/api/types";
import type { DayKey } from "~/features/views/days";
import { addDays, dayList, keyIn, keyOfUtc } from "~/features/views/days";
import { clock } from "~/features/views/format";

export type DayItem =
  | { type: "holiday"; id: string; holiday: Holiday }
  | {
      type: "event";
      id: string;
      occurrence: Occurrence;
      calendar: VisibleCalendar;
      // "09:00–10:00", "from 22:00", "until 02:00", or null for a whole day.
      time: string | null;
    }
  | {
      type: "task";
      id: string;
      task: NotesTask;
      time: string | null;
      // An open task past its last day, shown on today: its real due day.
      lateSince?: DayKey;
    };

export type Shown = {
  calendars: VisibleCalendar[];
  notesActive: boolean;
  holidaysActive: boolean;
};

// The days an occurrence covers. Whole days are stored in UTC with an exclusive end.
function eventDays(occurrence: Occurrence, timeZone: string) {
  if (occurrence.allDay) {
    return {
      first: keyOfUtc(occurrence.start),
      last: addDays(keyOfUtc(occurrence.end), -1),
    };
  }
  return {
    first: keyIn(occurrence.start, timeZone),
    last: keyIn(new Date(occurrence.end.getTime() - 1), timeZone),
  };
}

function eventTime(
  occurrence: Occurrence,
  day: DayKey,
  first: DayKey,
  last: DayKey,
  timeZone: string,
) {
  if (occurrence.allDay) return null;
  const from = clock(occurrence.start, timeZone);
  const to = clock(occurrence.end, timeZone);
  if (first === last) return `${from}–${to}`;
  if (day === first) return `from ${from}`;
  if (day === last) return `until ${to}`;
  return null;
}

function taskTime(task: NotesTask, day: DayKey) {
  const { when } = task;
  if (!when.time) return null;
  const last = when.endDate ?? when.date;
  if (day === when.date) {
    if (!when.endTime) return when.time;
    return last === when.date
      ? `${when.time}–${when.endTime}`
      : `from ${when.time}`;
  }
  if (day === last && when.endTime) return `until ${when.endTime}`;
  return null;
}

// The days of [first, last] inside [start, end).
function within(first: DayKey, last: DayKey, start: DayKey, end: DayKey) {
  const from = first < start ? start : first;
  const to = addDays(last, 1) > end ? end : addDays(last, 1);
  return from < to ? dayList(from, to) : [];
}

// Whole days first, tasks before events as on the web, then by start time. "until" rows are already running, so they go first.
function rank(item: DayItem) {
  if (item.type === "holiday") return "0";
  if (!item.time) return item.type === "task" ? "1" : "2";
  if (item.time.startsWith("until")) return "3";
  return `4${item.time.replace("from ", "")}`;
}

/** What each day of [start, end) shows: the shown calendars, Notes pages and holidays. */
export function itemsByDay(
  agenda: Agenda,
  shown: Shown,
  start: DayKey,
  end: DayKey,
  timeZone: string,
) {
  const days = new Map<DayKey, DayItem[]>(
    dayList(start, end).map((day) => [day, []]),
  );
  const add = (day: DayKey, item: DayItem) => days.get(day)?.push(item);
  const calendars = new Map(
    shown.calendars
      .filter((calendar) => calendar.active)
      .map((calendar) => [calendar.id, calendar]),
  );

  if (shown.holidaysActive) {
    for (const holiday of agenda.holidays) {
      add(holiday.date, {
        type: "holiday",
        id: `holiday:${holiday.date}:${holiday.name}`,
        holiday,
      });
    }
  }

  for (const occurrence of agenda.occurrences) {
    const calendar = calendars.get(occurrence.calendarId);
    if (!calendar) continue;
    const { first, last } = eventDays(occurrence, timeZone);
    for (const day of within(first, last, start, end)) {
      add(day, {
        type: "event",
        id: `${occurrence.id}:${day}`,
        occurrence,
        calendar,
        time: eventTime(occurrence, day, first, last, timeZone),
      });
    }
  }

  if (shown.notesActive) {
    // Open tasks past their due day move to today until someone ticks them off, as on the web.
    for (const task of agenda.overdue) {
      add(agenda.today, {
        type: "task",
        id: `${task.pageId}:${agenda.today}`,
        task,
        time: null,
        lateSince: task.when.date,
      });
    }
    // Open tasks without a date show on today too.
    for (const task of agenda.undated) {
      add(agenda.today, {
        type: "task",
        id: `${task.pageId}:${agenda.today}`,
        task: {
          ...task,
          done: false,
          undated: true,
          when: {
            date: agenda.today,
            time: null,
            endDate: null,
            endTime: null,
            remind: null,
          },
        },
        time: null,
      });
    }
    const late = new Set(agenda.overdue.map((task) => task.pageId));
    for (const task of agenda.tasks) {
      if (late.has(task.pageId)) continue;
      const first = task.when.date;
      const last = task.when.endDate ?? first;
      for (const day of within(first, last, start, end)) {
        add(day, {
          type: "task",
          id: `${task.pageId}:${day}`,
          task,
          time: taskTime(task, day),
        });
      }
    }
  }

  for (const items of days.values()) {
    items.sort(
      (a, b) =>
        rank(a).localeCompare(rank(b)) || titleOf(a).localeCompare(titleOf(b)),
    );
  }
  return days;
}

export function titleOf(item: DayItem) {
  if (item.type === "holiday") return item.holiday.name;
  if (item.type === "event") return item.occurrence.title;
  return item.task.title || "Untitled";
}
