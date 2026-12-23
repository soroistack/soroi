import type { Repeat } from "~/features/events/repeat";
import type { DayKey } from "~/features/views/days";
import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import {
  addDays,
  daysBetween,
  keyOfUtc,
  utcOfKey,
} from "~/features/views/days";

// What the event dialog edits. Dates and times are wall-clock values in the viewer's time zone.
export type EventForm = {
  calendarId: string;
  title: string;
  allDay: boolean;
  startDate: DayKey;
  startTime: string;
  // A whole-day event's last day, inclusive.
  endDate: DayKey;
  endTime: string;
  repeat: Repeat;
  repeatEvery: number;
  repeatWeekdays: number[];
  repeatEnds: RepeatEnds;
  repeatUntil: string;
  repeatCount: number;
  location: string;
  notes: string;
};

export type RepeatEnds = "never" | "on" | "after";

export type StoredEvent = {
  calendarId: string;
  title: string;
  allDay: boolean;
  repeat: Repeat;
  repeatUntil: string | null;
  repeatEvery: number;
  repeatWeekdays: number[];
  repeatCount: number | null;
  location: string;
  notes: string;
  seriesStart: Date;
  seriesEnd: Date;
};

export function zoned(day: DayKey, time: string, timeZone: string) {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const [h, min] = time.split(":").map(Number) as [number, number];
  return new Date(new TZDate(y, m - 1, d, h, min, timeZone).getTime());
}

const NO_REPEAT = {
  repeat: "none" as const,
  repeatEvery: 1,
  repeatWeekdays: [] as number[],
  repeatEnds: "never" as const,
  repeatUntil: "",
  repeatCount: 10,
};

const localDay = (date: Date, timeZone: string) =>
  format(new TZDate(date, timeZone), "yyyy-MM-dd");
export const localTime = (date: Date, timeZone: string) =>
  format(new TZDate(date, timeZone), "HH:mm");

export function newEventForm(input: {
  calendarId: string;
  day: DayKey;
  // Minutes after midnight, or null for a whole-day event.
  minutes: number | null;
}): EventForm {
  const base = {
    calendarId: input.calendarId,
    title: "",
    startDate: input.day,
    endDate: input.day,
    ...NO_REPEAT,
    location: "",
    notes: "",
  };
  if (input.minutes === null) {
    return { ...base, allDay: true, startTime: "09:00", endTime: "10:00" };
  }
  const start = Math.min(input.minutes, 23 * 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  const time = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
  return {
    ...base,
    allDay: false,
    startTime: time(start),
    endTime: time(Math.min(start + 60, 23 * 60 + 59)),
  };
}

// A new event from a link of another Soroi app, e.g. a planned meeting of Soroi Meet.
export function prefilledEventForm(
  input: {
    calendarId: string;
    title: string;
    start: Date;
    end: Date;
    place: string;
  },
  timeZone: string,
): EventForm {
  return {
    calendarId: input.calendarId,
    title: input.title,
    allDay: false,
    startDate: localDay(input.start, timeZone),
    startTime: localTime(input.start, timeZone),
    endDate: localDay(input.end, timeZone),
    endTime: localTime(input.end, timeZone),
    ...NO_REPEAT,
    location: input.place,
    notes: "",
  };
}

export function formOfEvent(event: StoredEvent, timeZone: string): EventForm {
  const common = {
    calendarId: event.calendarId,
    title: event.title,
    allDay: event.allDay,
    repeat: event.repeat,
    repeatEvery: event.repeatEvery,
    repeatWeekdays: event.repeatWeekdays,
    repeatEnds: event.repeatCount
      ? ("after" as const)
      : event.repeatUntil
        ? ("on" as const)
        : ("never" as const),
    repeatUntil: event.repeatUntil ?? "",
    repeatCount: event.repeatCount ?? 10,
    location: event.location,
    notes: event.notes,
  };
  if (event.allDay) {
    return {
      ...common,
      startDate: keyOfUtc(event.seriesStart),
      endDate: addDays(keyOfUtc(event.seriesEnd), -1),
      startTime: "09:00",
      endTime: "10:00",
    };
  }
  return {
    ...common,
    startDate: localDay(event.seriesStart, timeZone),
    startTime: localTime(event.seriesStart, timeZone),
    endDate: localDay(event.seriesEnd, timeZone),
    endTime: localTime(event.seriesEnd, timeZone),
  };
}

// Moves the end with the start, so the event keeps its length when its first day changes.
export function moveStartDate(form: EventForm, startDate: DayKey): EventForm {
  if (!startDate) return { ...form, startDate };
  const shift = form.startDate ? daysBetween(form.startDate, startDate) : 0;
  return {
    ...form,
    startDate,
    endDate: addDays(form.endDate || startDate, shift),
  };
}

// Moves the end with the start time, so a timed event keeps its length, like Google Calendar.
export function moveStartTime(form: EventForm, startTime: string): EventForm {
  const minutes = (day: DayKey, time: string) => {
    const [h = 0, m = 0] = time.split(":").map(Number);
    return daysBetween(form.startDate, day) * 1440 + h * 60 + m;
  };
  const length =
    minutes(form.endDate, form.endTime) -
    minutes(form.startDate, form.startTime);
  if (form.allDay || !form.startTime || length < 0)
    return { ...form, startTime };
  const end = minutes(form.startDate, startTime) + length;
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    ...form,
    startTime,
    endDate: addDays(form.startDate, Math.floor(end / 1440)),
    endTime: `${pad(Math.floor((end % 1440) / 60))}:${pad(end % 60)}`,
  };
}

export function fieldsOfForm(form: EventForm, timeZone: string) {
  const repeats = form.repeat !== "none";
  const startsAt = form.allDay
    ? utcOfKey(form.startDate)
    : zoned(form.startDate, form.startTime, timeZone);
  const endsAt = form.allDay
    ? utcOfKey(addDays(form.endDate, 1))
    : zoned(form.endDate, form.endTime, timeZone);
  return {
    calendarId: form.calendarId,
    title: form.title,
    allDay: form.allDay,
    startsAt,
    endsAt,
    repeat: form.repeat,
    repeatEvery: repeats ? Math.max(1, form.repeatEvery) : 1,
    repeatWeekdays: form.repeat === "weekly" ? form.repeatWeekdays : [],
    repeatUntil:
      repeats && form.repeatEnds === "on" && form.repeatUntil
        ? form.repeatUntil
        : null,
    repeatCount:
      repeats && form.repeatEnds === "after"
        ? Math.max(1, form.repeatCount)
        : null,
    location: form.location,
    notes: form.notes,
  };
}

/**
 * The changes to a saved event. savedNotes is the text the server has: the text the form opened with,
 * and the ticks made since. Notes that still match it stay out, so a save never undoes what
 * another person wrote there.
 */
export function changesOfForm(
  form: EventForm,
  savedNotes: string,
  timeZone: string,
) {
  const { notes, ...fields } = fieldsOfForm(form, timeZone);
  return notes === savedNotes ? fields : { ...fields, notes };
}
