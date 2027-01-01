import type { SkippedItem } from "@soroi/ui";
import type { ImportedEvent } from "~/features/import/import-input";
import type { SeriesRule } from "~/features/import/import-series";
import { plural } from "@soroi/ui";
import ICAL from "ical.js";
import { instant } from "~/features/feeds/ical-time";
import { eventNotes } from "~/features/import/event-notes";
import {
  IMPORT_ID_MAX,
  LOCATION_MAX,
  MAX_IMPORTED_EVENTS,
  NOTES_MAX,
  TITLE_MAX,
} from "~/features/import/import-input";
import { readSeries, tzidOf } from "~/features/import/import-series";

// `uid` is the event in the other app. A series there can become several events here.
export type IcsEvent = { uid: string; fields: ImportedEvent };

export type IcsFile = {
  events: IcsEvent[];
  notes: string[];
  skipped: SkippedItem[];
};

const DAY_MS = 86_400_000;
const MAX_DURATION_MS = 366 * DAY_MS;
const EMPTY_MS = 30 * 60_000;
// Room for the start of an occurrence after the id.
const UID_MAX = IMPORT_ID_MAX - 30;

const SINGLE: SeriesRule = {
  repeat: "none",
  repeatUntil: null,
  repeatEvery: 1,
  repeatWeekdays: [],
  repeatCount: null,
};

function readCalendars(text: string): ICAL.Component[] {
  let parsed: unknown[];
  try {
    parsed = ICAL.parse(text.replaceAll("\0", "")) as unknown[];
  } catch {
    throw new Error("This is not a calendar file, or a part of it is missing.");
  }
  // One calendar comes as ["vcalendar", ...], several as a list of them.
  const roots = Array.isArray(parsed[0]) ? parsed : [parsed];
  const calendars = roots
    .map((root) => new ICAL.Component(root as unknown[]))
    .filter((root) => root.name === "vcalendar");
  if (calendars.length === 0)
    throw new Error("There is no calendar in this file.");
  return calendars;
}

function durationOf(item: ICAL.Event, timeZone: string) {
  const tzid = tzidOf(item);
  const start = instant(item.startDate, tzid, timeZone);
  const end = instant(item.endDate, tzidOf(item, "dtend") ?? tzid, timeZone);
  return end.getTime() - start.getTime();
}

/** Reads an .ics file into the events Calendar can hold. `timeZone` is the person's own. */
export function readIcs(
  text: string,
  timeZone: string,
  now = new Date(),
): IcsFile {
  const events = new Map<string, IcsEvent>();
  const skipped: SkippedItem[] = [];
  const cut = new Set<string>();
  const empty = new Set<string>();
  const split = new Set<string>();
  const unended = new Set<string>();
  let todos = 0;
  let extras = false;

  function add(
    item: ICAL.Event,
    uid: string,
    importId: string,
    startsAt: Date,
    rule: SeriesRule,
  ) {
    const allDay = item.startDate.isDate;
    let duration = durationOf(item, timeZone);
    if (duration <= 0) {
      if (!allDay) empty.add(uid);
      duration = allDay ? DAY_MS : EMPTY_MS;
    }
    // A broken file can end a whole-day event in the middle of a day.
    if (allDay) duration = Math.ceil(duration / DAY_MS) * DAY_MS;
    const title = item.summary?.trim() || "No title";
    if (duration > MAX_DURATION_MS) {
      skipped.push({ name: title, reason: "it lasts longer than a year" });
      return;
    }
    const location = item.location?.trim() ?? "";
    const notes = eventNotes(item.description ?? "");
    if (
      title.length > TITLE_MAX ||
      location.length > LOCATION_MAX ||
      notes.length > NOTES_MAX
    )
      cut.add(uid);
    events.set(importId, {
      uid,
      fields: {
        importId,
        title: title.slice(0, TITLE_MAX),
        startsAt,
        endsAt: new Date(startsAt.getTime() + duration),
        allDay,
        location: location.slice(0, LOCATION_MAX),
        notes: notes.slice(0, NOTES_MAX),
        ...rule,
      },
    });
  }

  function addSeries(item: ICAL.Event, uid: string) {
    const { singles, series, cutAt } = readSeries(item, timeZone, now);
    if (singles.length > 0) split.add(uid);
    if (cutAt) unended.add(uid);
    if (series) {
      const { from, ...rule } = series;
      add(item, uid, uid, from.plannedAt, rule);
    }
    singles.forEach((single, i) => {
      if (single.item.component.getFirstPropertyValue("status") === "CANCELLED")
        return;
      const startsAt =
        single.item === item
          ? single.plannedAt
          : instant(
              single.item.startDate,
              tzidOf(single.item) ?? tzidOf(item),
              timeZone,
            );
      // Without a series the last one takes its id, so a later import never leaves both.
      const last = !series && i === singles.length - 1;
      add(
        single.item,
        uid,
        last ? uid : `${uid}/${single.plannedAt.toISOString()}`,
        startsAt,
        SINGLE,
      );
    });
  }

  for (const calendar of readCalendars(text)) {
    todos += calendar.getAllSubcomponents("vtodo").length;
    const items = calendar
      .getAllSubcomponents("vevent")
      .map((component) => new ICAL.Event(component));
    const uidOf = (item: ICAL.Event) =>
      (item.uid || `${item.summary ?? ""} ${item.startDate?.toString()}`).slice(
        0,
        UID_MAX,
      );
    const masters = new Map(
      items
        .filter((item) => !item.isRecurrenceException())
        .map((item) => [uidOf(item), item]),
    );
    const loose = items.filter((item) => {
      if (!item.isRecurrenceException()) return false;
      const master = masters.get(uidOf(item));
      if (master) master.relateException(item);
      return !master;
    });
    for (const item of [...masters.values(), ...loose]) {
      const uid = uidOf(item);
      const { component } = item;
      extras ||=
        component.hasProperty("attendee") ||
        component.hasProperty("attach") ||
        component.getFirstSubcomponent("valarm") !== null;
      const name = item.summary?.trim() || "No title";
      if (component.getFirstPropertyValue("status") === "CANCELLED") {
        skipped.push({ name, reason: "it is cancelled" });
        continue;
      }
      try {
        const startsAt = instant(item.startDate, tzidOf(item), timeZone);
        if (item.isRecurring()) addSeries(item, uid);
        else if (item.isRecurrenceException()) {
          const planned = instant(
            item.recurrenceId,
            tzidOf(item, "recurrence-id"),
            timeZone,
          );
          add(item, uid, `${uid}/${planned.toISOString()}`, startsAt, SINGLE);
        } else add(item, uid, uid, startsAt, SINGLE);
      } catch {
        skipped.push({ name, reason: "its date could not be read" });
      }
    }
  }

  const all = [...events.values()].sort(
    (a, b) => b.fields.endsAt.getTime() - a.fields.endsAt.getTime(),
  );
  const older = all.length - MAX_IMPORTED_EVENTS;
  const notes = [
    split.size > 0 &&
      `${plural(split.size, "repeating event has", "repeating events have")} skipped or changed days, another time zone, or a rule Soroi Calendar does not have. Those days come in as single events.`,
    unended.size > 0 &&
      `${plural(unended.size, "of them has", "of them have")} no end. You get the next two years.`,
    empty.size > 0 &&
      `${plural(empty.size, "event has", "events have")} no length. Each gets 30 minutes.`,
    cut.size > 0 &&
      `${plural(cut.size, "event has", "events have")} a text that is too long. The end of it is cut.`,
    older > 0 &&
      `This file has more than ${MAX_IMPORTED_EVENTS} events. The ${older} oldest stay out.`,
    todos > 0 &&
      `${plural(todos, "task stays", "tasks stay")} out. Soroi keeps tasks in Notes.`,
    extras && "Guests, reminders and attached files stay out.",
  ].filter((note) => typeof note === "string");
  return { events: all.slice(0, MAX_IMPORTED_EVENTS), notes, skipped };
}
