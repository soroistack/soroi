import { TZDate } from "@date-fns/tz";
import ICAL from "ical.js";
import { isValidTimeZone } from "~/features/views/days";

export type FeedEvent = {
  title: string;
  startsAt: Date;
  endsAt: Date;
  allDay: boolean;
  location: string;
  notes: string;
};

export type ParsedFeed = { name: string | null; events: FeedEvent[] };

// A feed can repeat forever. Calendar keeps the occurrences of this window only.
const PAST_DAYS = 400;
const FUTURE_DAYS = 2 * 365;
const MAX_EVENTS = 20_000;
// Steps of one series, counted from its first start, so a daily series from 1990 still ends.
const MAX_STEPS = 50_000;
const DAY_MS = 86_400_000;

type Time = ICAL.Time;

// Whole days go to UTC midnight. A time in a zone the feed describes (VTIMEZONE) converts with
// it. Many feeds name an IANA zone without describing it; ical.js then sees a floating time,
// so the zone comes from the TZID parameter.
function instant(time: Time, tzid: string | null): Date {
  if (time.isDate)
    return new Date(Date.UTC(time.year, time.month - 1, time.day));
  const zone = time.zone?.tzid;
  if (zone && zone !== "floating") return time.toJSDate();
  const parts = [
    time.year,
    time.month - 1,
    time.day,
    time.hour,
    time.minute,
    time.second,
  ] as const;
  if (tzid && isValidTimeZone(tzid)) {
    return new Date(new TZDate(...parts, tzid).getTime());
  }
  return new Date(Date.UTC(...parts));
}

function clip(text: string | null | undefined, max: number) {
  return (text ?? "").trim().slice(0, max);
}

function toRow(
  item: ICAL.Event,
  start: Time,
  end: Time | null,
  tzid: string | null,
): FeedEvent {
  const startsAt = instant(start, tzid);
  let endsAt = end ? instant(end, tzid) : startsAt;
  if (start.isDate && endsAt <= startsAt) {
    endsAt = new Date(startsAt.getTime() + DAY_MS);
  }
  if (endsAt < startsAt) endsAt = startsAt;
  return {
    title: clip(item.summary, 200) || "Busy",
    startsAt,
    endsAt,
    allDay: start.isDate,
    location: clip(item.location, 200),
    notes: clip(item.description, 5000),
  };
}

export function parseFeed(text: string, now = new Date()): ParsedFeed {
  let root: ICAL.Component;
  try {
    root = new ICAL.Component(ICAL.parse(text));
  } catch {
    return { name: null, events: [] };
  }
  const from = now.getTime() - PAST_DAYS * DAY_MS;
  const to = now.getTime() + FUTURE_DAYS * DAY_MS;
  const name = root.getFirstPropertyValue("x-wr-calname");

  const vevents = root.getAllSubcomponents("vevent");
  const masters = new Map<string, ICAL.Event>();
  const loose: ICAL.Event[] = [];
  for (const component of vevents) {
    const item = new ICAL.Event(component);
    if (!item.isRecurrenceException()) masters.set(item.uid, item);
  }
  // A changed occurrence of a series is its own VEVENT with RECURRENCE-ID.
  for (const component of vevents) {
    const item = new ICAL.Event(component);
    if (!item.isRecurrenceException()) continue;
    const master = masters.get(item.uid);
    if (master) master.relateException(item);
    else loose.push(item);
  }

  const events: FeedEvent[] = [];
  const inWindow = (row: FeedEvent) =>
    row.endsAt.getTime() >= from && row.startsAt.getTime() <= to;
  const tzidOf = (item: ICAL.Event) =>
    (item.component.getFirstProperty("dtstart")?.getParameter("tzid") as
      | string
      | undefined) ?? null;

  for (const item of [...masters.values(), ...loose]) {
    if (events.length >= MAX_EVENTS) break;
    if (!item.startDate) continue;
    const tzid = tzidOf(item);
    if (!item.isRecurring()) {
      const row = toRow(item, item.startDate, item.endDate ?? null, tzid);
      if (inWindow(row)) events.push(row);
      continue;
    }
    const it = item.iterator();
    let steps = 0;
    for (let next = it.next(); next; next = it.next()) {
      if (events.length >= MAX_EVENTS || ++steps > MAX_STEPS) break;
      if (instant(next, tzid).getTime() > to) break;
      const details = item.getOccurrenceDetails(next);
      const row = toRow(
        details.item,
        details.startDate,
        details.endDate,
        tzidOf(details.item) ?? tzid,
      );
      if (inWindow(row)) events.push(row);
    }
  }
  return {
    name: typeof name === "string" ? clip(name, 80) || null : null,
    events,
  };
}
