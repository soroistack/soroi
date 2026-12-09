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
  repeatUntil: string;
  location: string;
  notes: string;
};

export type StoredEvent = {
  calendarId: string;
  title: string;
  allDay: boolean;
  repeat: Repeat;
  repeatUntil: string | null;
  location: string;
  notes: string;
  seriesStart: Date;
  seriesEnd: Date;
};

function zoned(day: DayKey, time: string, timeZone: string) {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const [h, min] = time.split(":").map(Number) as [number, number];
  return new Date(new TZDate(y, m - 1, d, h, min, timeZone).getTime());
}

const localDay = (date: Date, timeZone: string) =>
  format(new TZDate(date, timeZone), "yyyy-MM-dd");
const localTime = (date: Date, timeZone: string) =>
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
    repeat: "none" as const,
    repeatUntil: "",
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
    repeat: "none",
    repeatUntil: "",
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
    repeatUntil: event.repeatUntil ?? "",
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

export function fieldsOfForm(form: EventForm, timeZone: string) {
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
    repeatUntil:
      form.repeat === "none" || !form.repeatUntil ? null : form.repeatUntil,
    location: form.location,
    notes: form.notes,
  };
}
