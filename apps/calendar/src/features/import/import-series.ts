import type { ImportedEvent } from "~/features/import/import-input";
import ICAL from "ical.js";
import {
  MAX_REPEAT_COUNT,
  MAX_REPEAT_EVERY,
  occurrenceStarts,
} from "~/features/events/repeat";
import { instant } from "~/features/feeds/ical-time";
import { keyIn } from "~/features/views/days";

export type Occurrence = {
  // When the series puts it. A moved occurrence starts at another time.
  plannedAt: Date;
  // The series itself, or the changed version of this one occurrence.
  item: ICAL.Event;
};

export type SeriesRule = Pick<
  ImportedEvent,
  "repeat" | "repeatUntil" | "repeatEvery" | "repeatWeekdays" | "repeatCount"
>;

// A series without an end is read this far ahead.
const FUTURE_MS = 2 * 366 * 86_400_000;
const MAX_STEPS = 50_000;
// occurrenceStarts returns this many at most, so a longer series is compared up to here.
const COMPARED = 1_000;

const REPEAT = {
  DAILY: "daily",
  WEEKLY: "weekly",
  MONTHLY: "monthly",
  YEARLY: "yearly",
} as const;
const WEEKDAYS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];

export function tzidOf(item: ICAL.Event, property = "dtstart") {
  const tzid = item.component.getFirstProperty(property)?.getParameter("tzid");
  return typeof tzid === "string" ? tzid : null;
}

function datesOf(item: ICAL.Event, property: string, timeZone: string) {
  return item.component.getAllProperties(property).flatMap((line) => {
    const tzid = line.getParameter("tzid");
    return line
      .getValues()
      .map((value) =>
        instant(
          value instanceof ICAL.Period ? value.start : (value as ICAL.Time),
          typeof tzid === "string" ? tzid : null,
          timeZone,
        ).getTime(),
      );
  });
}

function ruleOf(
  item: ICAL.Event,
  occurrences: Occurrence[],
  whole: boolean,
  ended: boolean,
  horizon: Date,
  timeZone: string,
): SeriesRule | null {
  const [line, ...more] = item.component.getAllProperties("rrule");
  const rule = line?.getFirstValue();
  if (!(rule instanceof ICAL.Recur) || more.length > 0) return null;
  const repeat = REPEAT[rule.freq as keyof typeof REPEAT];
  if (!repeat || rule.interval > MAX_REPEAT_EVERY) return null;

  const allDay = item.startDate.isDate;
  const zone = allDay ? "UTC" : timeZone;
  const first = occurrences[0]!.plannedAt;
  const last = occurrences.at(-1)!.plannedAt;
  const weekdays =
    repeat === "weekly"
      ? rule
          .getComponent("BYDAY")
          .map((day) => WEEKDAYS.indexOf(String(day)) + 1)
          .sort((a, b) => a - b)
      : [];
  if (weekdays.includes(0)) return null;
  const keepsCount =
    ended && whole && !!rule.count && rule.count <= MAX_REPEAT_COUNT;
  const found: SeriesRule = {
    repeat,
    repeatEvery: rule.interval,
    repeatWeekdays: weekdays.length > 1 ? weekdays : [],
    repeatCount: keepsCount ? rule.count : null,
    repeatUntil: ended && !keepsCount ? keyIn(last, zone) : null,
  };

  // Calendar knows fewer rules than iCalendar. The rule counts only when it gives the same times.
  const starts = occurrenceStarts(
    {
      ...found,
      startsAt: first,
      endsAt: new Date(first.getTime() + 1),
      allDay,
    },
    first,
    new Date((ended ? last : horizon).getTime() + 1),
    timeZone,
  );
  const same =
    starts.length === Math.min(occurrences.length, COMPARED) &&
    starts.every(
      (start, i) => start.getTime() === occurrences[i]!.plannedAt.getTime(),
    );
  return same ? found : null;
}

/**
 * Splits a series into single events and the part that can stay a series. Calendar has no skipped or
 * changed days inside a series, so everything up to the last such day becomes single events.
 */
export function readSeries(item: ICAL.Event, timeZone: string, now: Date) {
  const tzid = tzidOf(item);
  const start = instant(item.startDate, tzid, timeZone);
  const horizon = new Date(
    Math.max(now.getTime(), start.getTime()) + FUTURE_MS,
  );
  const finite = item.component
    .getAllProperties("rrule")
    .every((line) => (line.getFirstValue() as ICAL.Recur).isFinite());

  const occurrences: Occurrence[] = [];
  let lastSpecial = Math.max(
    -Infinity,
    ...datesOf(item, "exdate", timeZone),
    ...datesOf(item, "rdate", timeZone),
  );
  let ended = true;
  const iterator = item.iterator();
  for (let next = iterator.next(); next; next = iterator.next()) {
    const plannedAt = instant(next, tzid, timeZone);
    if (occurrences.length >= MAX_STEPS || (!finite && plannedAt > horizon)) {
      ended = false;
      break;
    }
    const details = item.getOccurrenceDetails(next);
    if (details.item !== item)
      lastSpecial = Math.max(lastSpecial, plannedAt.getTime());
    occurrences.push({ plannedAt, item: details.item });
  }

  const at = occurrences.findIndex(
    ({ plannedAt }) => plannedAt.getTime() > lastSpecial,
  );
  const tail = at === -1 ? [] : occurrences.slice(at);
  const rule =
    tail.length > 1 || (tail.length === 1 && !ended)
      ? ruleOf(item, tail, at === 0, ended, horizon, timeZone)
      : null;
  return rule
    ? { singles: occurrences.slice(0, at), series: { ...rule, from: tail[0]! } }
    : { singles: occurrences, series: null, cutAt: ended ? null : horizon };
}
