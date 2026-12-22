import type { EventKind } from "~/features/events/kind";
import type { Repeat } from "~/features/events/repeat";
import type { DayKey } from "~/features/views/days";

// The router outputs and inputs of apps/calendar that the phone uses. Change them when the server changes.

export type ColorId =
  | "rose"
  | "orange"
  | "amber"
  | "lime"
  | "green"
  | "teal"
  | "sky"
  | "indigo"
  | "violet"
  | "pink";

export type CalendarRole = "owner" | "view" | "edit";

export type VisibleCalendar = {
  id: string;
  name: string;
  color: ColorId;
  ownerId: string;
  ownerName: string;
  role: CalendarRole;
  sharedWith: number;
  listed: boolean;
  active: boolean;
  // A calendar from an iCal link. The server reads it, so its events are read-only.
  feed: boolean;
  feedUrl: string | null;
  feedSyncedAt: Date | null;
  feedError: string | null;
};

export type CalendarList = {
  calendars: VisibleCalendar[];
  notesActive: boolean;
  holidays: {
    country: string | null;
    countryName: string | null;
    active: boolean;
  };
};

export type EventFields = {
  calendarId: string;
  kind: EventKind;
  birthYearKnown: boolean;
  title: string;
  startsAt: Date;
  endsAt: Date;
  allDay: boolean;
  repeat: Repeat;
  repeatUntil: string | null;
  repeatEvery: number;
  // Weekly only: ISO weekdays, 1 is Monday. Empty means the weekday of the first start.
  repeatWeekdays: number[];
  repeatCount: number | null;
  location: string;
  notes: string;
};

// Notes left out of a change stay as they are on the server.
export type EventChanges = Omit<EventFields, "notes"> & { notes?: string };

export type NoteCheck = {
  eventId: string;
  line: number;
  // The checkbox text the person saw. The server refuses the tick when it has changed.
  text: string;
  done: boolean;
};

export type Occurrence = Omit<EventFields, "startsAt" | "endsAt"> & {
  id: string;
  start: Date;
  end: Date;
  seriesStart: Date;
  seriesEnd: Date;
};

export type NotesWhen = {
  date: string;
  time: string | null;
  endDate: string | null;
  endTime: string | null;
  remind: number | null;
};

export type NotesTask = {
  pageId: string;
  title: string;
  when: NotesWhen;
  // Null for a dated page that is not a task.
  done: boolean | null;
  // Set on an open task without a date, shown on today.
  undated?: true;
};

export type Holiday = { date: DayKey; name: string; localName: string };

export type Agenda = {
  occurrences: Occurrence[];
  tasks: NotesTask[];
  // Open tasks past their last day. Only when the range has today; the phone shows them on today.
  overdue: NotesTask[];
  // Open tasks without a date. Only when the range has today; the phone shows them on today.
  undated: { pageId: string; title: string }[];
  today: DayKey;
  holidays: Holiday[];
};

export type PlanInput = {
  pageId: string;
  when: {
    date: string;
    time: string | null;
    endDate: string | null;
    endTime: string | null;
  } | null;
  done: boolean | null;
  today?: string;
};
