import type { Actor } from "~/features/calendars/server/service";
import type { EventKind } from "~/features/events/kind";
import type { Repeat } from "~/features/events/repeat";
import type { DayKey } from "~/features/views/days";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, eq, gt, gte, inArray, isNull, lt, ne, or } from "drizzle-orm";
import {
  requireCalendar,
  viewerSettings,
  visibleCalendars,
} from "~/features/calendars/server/service";
import { BIRTHDAY_BASE_YEAR } from "~/features/events/kind";
import { checkText, setCheck } from "~/features/events/notes-markdown";
import {
  MAX_REPEAT_COUNT,
  MAX_REPEAT_EVERY,
  occurrenceStarts,
} from "~/features/events/repeat";
import { event } from "~/features/events/server/schema";
import { holidaysBetween } from "~/features/holidays/server/holidays";
import {
  notesTasks,
  overdueNotesTasks,
  undatedNotesTasks,
} from "~/features/tasks/server/notes-tasks";
import {
  addDays,
  dayStart,
  isDayKey,
  keyIn,
  todayIn,
  utcOfKey,
} from "~/features/views/days";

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
  repeatWeekdays: number[];
  repeatCount: number | null;
  location: string;
  notes: string;
};

// What callers send. Repeat details they leave out get the plain defaults.
export type EventInput = Omit<
  EventFields,
  "repeatEvery" | "repeatWeekdays" | "repeatCount"
> &
  Partial<Pick<EventFields, "repeatEvery" | "repeatWeekdays" | "repeatCount">>;

export type Occurrence = Omit<EventFields, "startsAt" | "endsAt"> & {
  id: string;
  // The times of this occurrence. The series keeps startsAt and endsAt of the first one.
  start: Date;
  end: Date;
  seriesStart: Date;
  seriesEnd: Date;
};

const MAX_DURATION_MS = 366 * 86_400_000;

const isUtcMidnight = (date: Date) => date.getTime() % 86_400_000 === 0;

// One check for the app and the MCP, so both refuse the same events.
export function checkFields(fields: EventFields) {
  const problem = (() => {
    if (!fields.title.trim()) return "Give the event a title.";
    if (fields.title.length > 200) return "The title is too long.";
    if (
      Number.isNaN(fields.startsAt.getTime()) ||
      Number.isNaN(fields.endsAt.getTime())
    )
      return "The start or end is not a valid time.";
    if (fields.endsAt <= fields.startsAt)
      return "The event must end after it starts.";
    if (fields.endsAt.getTime() - fields.startsAt.getTime() > MAX_DURATION_MS)
      return "An event can last a year at most.";
    if (
      fields.allDay &&
      !(isUtcMidnight(fields.startsAt) && isUtcMidnight(fields.endsAt))
    )
      return "A whole-day event starts and ends at midnight UTC.";
    if (fields.repeatUntil !== null && !isDayKey(fields.repeatUntil))
      return "Repeat until must be a date like 2026-12-31.";
    if (fields.repeat === "none" && fields.repeatUntil !== null)
      return "Repeat until needs a repeat.";
    if (
      !Number.isInteger(fields.repeatEvery) ||
      fields.repeatEvery < 1 ||
      fields.repeatEvery > MAX_REPEAT_EVERY
    )
      return `Repeat every must be a whole number from 1 to ${MAX_REPEAT_EVERY}.`;
    if (
      fields.repeatWeekdays.some(
        (day) => !Number.isInteger(day) || day < 1 || day > 7,
      )
    )
      return "Weekdays are numbers from 1 (Monday) to 7 (Sunday).";
    if (
      fields.repeatCount !== null &&
      (!Number.isInteger(fields.repeatCount) ||
        fields.repeatCount < 1 ||
        fields.repeatCount > MAX_REPEAT_COUNT)
    )
      return `The number of times must be from 1 to ${MAX_REPEAT_COUNT}.`;
    if (fields.repeatCount !== null && fields.repeatUntil !== null)
      return "Give an end date or a number of times, not both.";
    if (
      fields.kind === "birthday" &&
      !(
        fields.allDay &&
        fields.repeat === "yearly" &&
        fields.repeatUntil === null &&
        fields.repeatEvery === 1 &&
        fields.repeatCount === null &&
        fields.endsAt.getTime() - fields.startsAt.getTime() === 86_400_000
      )
    )
      return "A birthday is one whole day that comes back every year.";
    if (
      fields.kind === "birthday" &&
      !fields.birthYearKnown &&
      fields.startsAt.getUTCFullYear() !== BIRTHDAY_BASE_YEAR
    )
      return `A birthday without a year is stored in ${BIRTHDAY_BASE_YEAR}.`;
    if (fields.location.length > 200) return "The place is too long.";
    if (fields.notes.length > 5000) return "The notes are too long.";
    return null;
  })();
  if (problem) throw new TRPCError({ code: "BAD_REQUEST", message: problem });
  const repeats = fields.repeat !== "none";
  return {
    ...fields,
    // A single event keeps no repeat details, and only a weekly series keeps weekdays.
    repeatEvery: repeats ? fields.repeatEvery : 1,
    repeatWeekdays:
      fields.repeat === "weekly"
        ? [...new Set(fields.repeatWeekdays)].sort((a, b) => a - b)
        : [],
    repeatCount: repeats ? fields.repeatCount : null,
    title: fields.title.trim(),
    // A birthday has only a name and a day.
    location: fields.kind === "birthday" ? "" : fields.location.trim(),
    notes: fields.kind === "birthday" ? "" : fields.notes,
    birthYearKnown: fields.kind === "birthday" && fields.birthYearKnown,
  };
}

async function findEvent(db: DbOrTx, actor: Actor, eventId: string) {
  const [found] = await db.select().from(event).where(eq(event.id, eventId));
  // Events of calendars the person cannot see do not exist for them.
  const calendars = await visibleCalendars(db, actor);
  const home = found && calendars.find((row) => row.id === found.calendarId);
  if (!found || !home) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Event not found." });
  }
  return { found, home };
}

export async function getEvent(db: DbOrTx, actor: Actor, eventId: string) {
  return (await findEvent(db, actor, eventId)).found;
}

/**
 * id is one the app made for the new event. The same id again changes that event, so a save sent
 * again after a lost answer makes no second one.
 */
export async function createEvent(
  db: DbOrTx,
  actor: Actor,
  { id, ...fields }: EventInput & { id?: string },
) {
  const checked = checkFields({
    ...fields,
    repeatEvery: fields.repeatEvery ?? 1,
    repeatWeekdays: fields.repeatWeekdays ?? [],
    repeatCount: fields.repeatCount ?? null,
  });
  await requireCalendar(db, actor, checked.calendarId, "edit");
  const [created] = await db
    .insert(event)
    .values({
      ...checked,
      id,
      createdBy: actor.userId,
      updatedBy: actor.userId,
    })
    .onConflictDoNothing({ target: event.id })
    .returning({ id: event.id });
  if (created) return created;
  await updateEvent(db, actor, id!, checked);
  return { id: id! };
}

export async function updateEvent(
  db: DbOrTx,
  actor: Actor,
  eventId: string,
  changes: Partial<EventFields>,
) {
  const { found } = await findEvent(db, actor, eventId);
  await requireCalendar(db, actor, found.calendarId, "edit");
  const checked = checkFields({ ...found, ...changes });
  // Moving an event to another calendar needs the right to change that one too.
  if (checked.calendarId !== found.calendarId) {
    await requireCalendar(db, actor, checked.calendarId, "edit");
  }
  await db
    .update(event)
    .set({ ...checked, updatedBy: actor.userId, updatedAt: new Date() })
    .where(eq(event.id, eventId));
}

/**
 * Ticks one checkbox line of the notes. It changes only that line under a row lock, so two people
 * can tick the same list at once. text is the line the person saw.
 */
export async function checkNote(
  db: DbOrTx,
  actor: Actor,
  eventId: string,
  input: { line: number; text: string; done: boolean },
) {
  const { found } = await findEvent(db, actor, eventId);
  await requireCalendar(db, actor, found.calendarId, "edit");
  await db.transaction(async (tx) => {
    const [current] = await tx
      .select({ notes: event.notes })
      .from(event)
      .where(eq(event.id, eventId))
      .for("update");
    if (!current || checkText(current.notes, input.line) !== input.text) {
      throw new TRPCError({
        code: "CONFLICT",
        message: "The notes have changed. Close the event and open it again.",
      });
    }
    await tx
      .update(event)
      .set({
        notes: setCheck(current.notes, input.line, input.done),
        updatedBy: actor.userId,
        updatedAt: new Date(),
      })
      .where(eq(event.id, eventId));
  });
}

export async function deleteEvent(db: DbOrTx, actor: Actor, eventId: string) {
  const { found } = await findEvent(db, actor, eventId);
  await requireCalendar(db, actor, found.calendarId, "edit");
  await db.delete(event).where(eq(event.id, eventId));
}

/**
 * Every occurrence in the days [start, end) of the given calendars, or of the person's list.
 * Inactive calendars are included: the views hide them, so a toggle needs no new request.
 */
export async function listOccurrences(
  db: DbOrTx,
  actor: Actor,
  range: { start: DayKey; end: DayKey; timeZone: string },
  calendarIds?: string[],
): Promise<Occurrence[]> {
  const visible = await visibleCalendars(db, actor);
  const ids = visible
    .filter((row) => (calendarIds ? calendarIds.includes(row.id) : row.listed))
    .map((row) => row.id);
  if (ids.length === 0) return [];
  // Timed events count in the viewer's time zone, whole-day events in UTC where they are stored.
  const timed = {
    from: dayStart(range.start, range.timeZone),
    to: dayStart(range.end, range.timeZone),
  };
  const wholeDay = { from: utcOfKey(range.start), to: utcOfKey(range.end) };
  const rows = await db
    .select()
    .from(event)
    .where(
      and(
        inArray(event.calendarId, ids),
        lt(event.startsAt, utcOfKey(addDays(range.end, 1))),
        or(
          and(
            eq(event.repeat, "none"),
            gt(event.endsAt, utcOfKey(addDays(range.start, -1))),
          ),
          and(
            ne(event.repeat, "none"),
            // A day of slack: repeatUntil is a day in some time zone.
            or(
              isNull(event.repeatUntil),
              gte(event.repeatUntil, addDays(range.start, -1)),
            ),
          ),
        ),
      ),
    );
  return rows
    .flatMap((row) => {
      const duration = row.endsAt.getTime() - row.startsAt.getTime();
      const { from, to } = row.allDay ? wholeDay : timed;
      return occurrenceStarts(row, from, to, range.timeZone).map((start) => ({
        id: row.id,
        calendarId: row.calendarId,
        kind: row.kind,
        birthYearKnown: row.birthYearKnown,
        title: row.title,
        allDay: row.allDay,
        repeat: row.repeat,
        repeatUntil: row.repeatUntil,
        repeatEvery: row.repeatEvery,
        repeatWeekdays: row.repeatWeekdays,
        repeatCount: row.repeatCount,
        location: row.location,
        notes: row.notes,
        start,
        end: new Date(start.getTime() + duration),
        seriesStart: row.startsAt,
        seriesEnd: row.endsAt,
      }));
    })
    .sort(
      (a, b) =>
        a.start.getTime() - b.start.getTime() || a.title.localeCompare(b.title),
    );
}

export async function agenda(
  db: DbOrTx,
  actor: Actor,
  range: { start: DayKey; end: DayKey; timeZone: string },
) {
  const settings = await viewerSettings(db, actor);
  // Like inactive calendars, hidden holidays still come along, so the toggle needs no new request.
  const today = todayIn(range.timeZone);
  const showsToday = range.start <= today && today < range.end;
  const [occurrences, tasks, overdue, undated, holidays] = await Promise.all([
    listOccurrences(db, actor, range),
    notesTasks(db, actor.userId, range.start, range.end),
    showsToday
      ? overdueNotesTasks(db, actor.userId, today, range.timeZone)
      : [],
    showsToday
      ? undatedNotesTasks(db, actor.userId, today, range.timeZone)
      : [],
    settings.holidayCountry
      ? holidaysBetween(db, settings.holidayCountry, range.start, range.end)
      : [],
  ]);
  return { occurrences, tasks, overdue, undated, today, holidays };
}

/**
 * The stored events of the person's list, not expanded: every series, and single events that end
 * after `since`. The desktop app keeps this copy and expands the repeats itself.
 */
export async function listEvents(db: DbOrTx, actor: Actor, since: Date) {
  const ids = (await visibleCalendars(db, actor))
    .filter((row) => row.listed)
    .map((row) => row.id);
  if (ids.length === 0) return [];
  const rows = await db
    .select()
    .from(event)
    .where(
      and(
        inArray(event.calendarId, ids),
        or(ne(event.repeat, "none"), gt(event.endsAt, since)),
      ),
    );
  return rows.map((row) => ({
    id: row.id,
    calendarId: row.calendarId,
    kind: row.kind,
    birthYearKnown: row.birthYearKnown,
    title: row.title,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    allDay: row.allDay,
    repeat: row.repeat,
    repeatUntil: row.repeatUntil,
    repeatEvery: row.repeatEvery,
    repeatWeekdays: row.repeatWeekdays,
    repeatCount: row.repeatCount,
    location: row.location,
    notes: row.notes,
  }));
}

const SERIES_HORIZON_DAYS = 400;

export type Series = Omit<Occurrence, "start" | "end"> & {
  // The next time the event happens, or null when the series has ended.
  next: Date | null;
};

// Every repeating event of the person's list, with its next time. Ended series come last.
export async function listSeries(
  db: DbOrTx,
  actor: Actor,
  timeZone: string,
  now = new Date(),
): Promise<Series[]> {
  const ids = (await visibleCalendars(db, actor))
    .filter((row) => row.listed)
    .map((row) => row.id);
  if (ids.length === 0) return [];
  const rows = await db
    .select()
    .from(event)
    .where(and(inArray(event.calendarId, ids), ne(event.repeat, "none")));
  // Whole-day events count from the start of today, so today's birthday is still "next".
  const today = utcOfKey(keyIn(now, timeZone));
  return rows
    .map((row) => {
      const from = row.allDay ? today : now;
      const to = new Date(from.getTime() + SERIES_HORIZON_DAYS * 86_400_000);
      const [next] = occurrenceStarts(row, from, to, timeZone);
      return {
        id: row.id,
        calendarId: row.calendarId,
        kind: row.kind,
        birthYearKnown: row.birthYearKnown,
        title: row.title,
        allDay: row.allDay,
        repeat: row.repeat,
        repeatUntil: row.repeatUntil,
        repeatEvery: row.repeatEvery,
        repeatWeekdays: row.repeatWeekdays,
        repeatCount: row.repeatCount,
        location: row.location,
        notes: row.notes,
        seriesStart: row.startsAt,
        seriesEnd: row.endsAt,
        next: next ?? null,
      };
    })
    .sort(
      (a, b) =>
        (a.next?.getTime() ?? Infinity) - (b.next?.getTime() ?? Infinity) ||
        a.title.localeCompare(b.title),
    );
}
