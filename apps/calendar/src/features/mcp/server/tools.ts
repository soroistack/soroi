import type {
  Actor,
  VisibleCalendar,
} from "~/features/calendars/server/service";
import type { EventFields, Occurrence } from "~/features/events/server/service";
import type { DbOrTx } from "~/platform/db";
import { TZDate } from "@date-fns/tz";
import { memberColors } from "@soroi/suite";
import { format } from "date-fns";
import { z } from "zod/v4";
import { ACCESS_LEVELS } from "~/features/calendars/access";
import {
  createCalendar,
  setShare,
  visibleCalendars,
} from "~/features/calendars/server/service";
import { BIRTHDAY_BASE_YEAR } from "~/features/events/kind";
import {
  MAX_REPEAT_COUNT,
  MAX_REPEAT_EVERY,
  REPEATS,
} from "~/features/events/repeat";
import {
  createEvent,
  deleteEvent,
  getEvent,
  listOccurrences,
  updateEvent,
} from "~/features/events/server/service";
import { peopleKnownTo } from "~/features/members/server/members";
import { notesTasks } from "~/features/tasks/server/notes-tasks";
import {
  addDays,
  isDayKey,
  isValidTimeZone,
  keyOfUtc,
  utcOfKey,
} from "~/features/views/days";

// The person and agent behind one MCP call, from Account's relay token.
export interface McpActor extends Actor {
  canWrite: boolean;
}

export interface ToolContext {
  db: DbOrTx;
  actor: McpActor;
  baseUrl: string;
}

export interface ToolOutput {
  text: string;
  data?: unknown;
  isError?: boolean;
}

// Method syntax keeps the input parameter bivariant, so typed tools fit in one list.
export interface McpTool<TInput = unknown> {
  name: string;
  title: string;
  description: string;
  write: boolean;
  input: z.ZodType<TInput>;
  run(ctx: ToolContext, input: TInput): Promise<ToolOutput>;
}

function defineTool<TInput>(tool: McpTool<TInput>) {
  return tool as McpTool;
}

const plural = (n: number, word: string) =>
  `${n} ${word}${n === 1 ? "" : "s"}.`;

const fail = (text: string): ToolOutput => ({ isError: true, text });

const dayUrl = (ctx: ToolContext, day: string) =>
  `${ctx.baseUrl}/?view=week&date=${day}`;

// A calendar by id or by name. The person's own calendar wins when two share a name.
function calendarByRef(calendars: VisibleCalendar[], ref: string) {
  const wanted = ref.trim().toLowerCase();
  return (
    calendars.find((row) => row.id === ref.trim()) ??
    calendars.find(
      (row) => row.role === "owner" && row.name.toLowerCase() === wanted,
    ) ??
    calendars.find((row) => row.name.toLowerCase() === wanted)
  );
}

const dayKey = z.string().refine(isDayKey, "Use a date like 2026-12-04.");
const timeZone = z
  .string()
  .refine(isValidTimeZone, "Use an IANA time zone like Europe/Tallinn.")
  .default("UTC")
  .describe(
    "IANA time zone for the days and the times in the answer. Default UTC.",
  );
const calendarRef = z
  .string()
  .min(1)
  .describe("The calendar id, or its exact name.");
const instantOrDay = z
  .string()
  .describe(
    "A time with its offset, like 2026-12-04T10:00:00+02:00. For a whole-day event, a date like 2026-12-04.",
  );

const eventFields = {
  title: z.string().trim().min(1).max(200),
  allDay: z
    .boolean()
    .optional()
    .describe(
      "A whole-day event. Start and end are dates; end is the last day.",
    ),
  repeat: z.enum(REPEATS).optional(),
  repeatUntil: dayKey
    .nullable()
    .optional()
    .describe("The last day a repeat may start on."),
  repeatEvery: z
    .number()
    .int()
    .min(1)
    .max(MAX_REPEAT_EVERY)
    .optional()
    .describe("Every n days, weeks, months or years of repeat. Default 1."),
  repeatWeekdays: z
    .array(z.number().int().min(1).max(7))
    .max(7)
    .optional()
    .describe(
      "Weekly repeat only: the weekdays, 1 is Monday and 7 is Sunday. Empty means the weekday of the start.",
    ),
  repeatCount: z
    .number()
    .int()
    .min(1)
    .max(MAX_REPEAT_COUNT)
    .nullable()
    .optional()
    .describe(
      "The repeat ends after this many times, the first included. Not together with repeatUntil.",
    ),
  location: z.string().max(200).optional(),
  notes: z
    .string()
    .max(5000)
    .optional()
    .describe(
      "Markdown: # headings, **bold**, *italic*, - and 1. lists, [text](https://link), and - [ ] or - [x] lines as checkboxes the person can tick in the event.",
    ),
};

// Turns the agent's start and end into stored times. A whole-day end is the last day, inclusive.
function parseTimes(start: string, end: string | undefined, allDay: boolean) {
  if (allDay) {
    const last = end ?? start;
    if (!isDayKey(start) || !isDayKey(last))
      return { error: "A whole-day event needs dates like 2026-12-04." };
    return { startsAt: utcOfKey(start), endsAt: utcOfKey(addDays(last, 1)) };
  }
  const instant = z.iso.datetime({ offset: true });
  if (
    !instant.safeParse(start).success ||
    (end && !instant.safeParse(end).success)
  ) {
    return {
      error: "Give times with an offset, like 2026-12-04T10:00:00+02:00.",
    };
  }
  const startsAt = new Date(start);
  // One hour when the agent gives no end.
  const endsAt = end ? new Date(end) : new Date(startsAt.getTime() + 3_600_000);
  return { startsAt, endsAt };
}

function shown(row: Occurrence, calendars: VisibleCalendar[], zone: string) {
  const local = (date: Date) =>
    format(new TZDate(date, zone), "yyyy-MM-dd'T'HH:mmXXX");
  return {
    id: row.id,
    title: row.title,
    ...(row.kind === "birthday"
      ? { birthday: true, birthYearKnown: row.birthYearKnown }
      : {}),
    calendar: calendars.find((item) => item.id === row.calendarId)?.name ?? "",
    allDay: row.allDay,
    start: row.allDay ? keyOfUtc(row.start) : local(row.start),
    end: row.allDay ? addDays(keyOfUtc(row.end), -1) : local(row.end),
    ...(row.repeat === "none"
      ? {}
      : {
          repeat: row.repeat,
          repeatUntil: row.repeatUntil,
          ...(row.repeatEvery > 1 ? { repeatEvery: row.repeatEvery } : {}),
          ...(row.repeatWeekdays.length
            ? { repeatWeekdays: row.repeatWeekdays }
            : {}),
          ...(row.repeatCount ? { repeatCount: row.repeatCount } : {}),
        }),
    ...(row.location ? { location: row.location } : {}),
    ...(row.notes ? { notes: row.notes } : {}),
  };
}

export const tools: McpTool[] = [
  defineTool({
    name: "list_calendars",
    title: "List calendars",
    description:
      "Lists the calendars the person can see: their own and the ones others shared with them. inList and active say whether the person shows it.",
    write: false,
    input: z.object({}),
    run: async (ctx) => {
      const calendars = await visibleCalendars(ctx.db, ctx.actor);
      return {
        text: plural(calendars.length, "calendar"),
        data: calendars.map((row) => ({
          id: row.id,
          name: row.name,
          color: row.color,
          owner: row.role === "owner" ? "you" : row.ownerName,
          yourAccess: row.role,
          inList: row.listed,
          active: row.active,
        })),
      };
    },
  }),
  defineTool({
    name: "list_events",
    title: "List events",
    description:
      "Lists the events from the first to the last day, inclusive, with repeats as single occurrences. Without calendar it reads the calendars in the person's list. Also returns the dated pages (tasks) from Soroi Notes.",
    write: false,
    input: z.object({
      from: dayKey,
      to: dayKey,
      timeZone,
      calendar: calendarRef.optional(),
    }),
    run: async (ctx, input) => {
      if (input.to < input.from) return fail("to must not be before from.");
      if (input.to > addDays(input.from, 366))
        return fail("List a year at most.");
      const calendars = await visibleCalendars(ctx.db, ctx.actor);
      const one = input.calendar
        ? calendarByRef(calendars, input.calendar)
        : undefined;
      if (input.calendar && !one)
        return fail(`No calendar "${input.calendar}". Call list_calendars.`);
      const range = {
        start: input.from,
        end: addDays(input.to, 1),
        timeZone: input.timeZone,
      };
      const [rows, tasks] = await Promise.all([
        listOccurrences(ctx.db, ctx.actor, range, one ? [one.id] : undefined),
        one ? [] : notesTasks(ctx.db, ctx.actor.userId, range.start, range.end),
      ]);
      return {
        text: `${plural(rows.length, "event")}${tasks.length ? ` ${plural(tasks.length, "Notes page")}` : ""} Open ${dayUrl(ctx, input.from)}`,
        data: {
          events: rows.map((row) => shown(row, calendars, input.timeZone)),
          ...(tasks.length ? { notesPages: tasks } : {}),
        },
      };
    },
  }),
  defineTool({
    name: "create_event",
    title: "Create event",
    description:
      "Creates an event. Without calendar it goes to the person's first own calendar. Without end a timed event lasts one hour. Notes take Markdown, with - [ ] checkboxes.",
    write: true,
    input: z.object({
      calendar: calendarRef.optional(),
      start: instantOrDay,
      end: instantOrDay.optional(),
      birthday: z
        .boolean()
        .optional()
        .describe(
          "A birthday: title is the person's name, start is the date, no end. It comes back every year.",
        ),
      birthYearKnown: z
        .boolean()
        .optional()
        .describe(
          "Birthdays only: true when the year in start is the real year of birth. Then the age shows.",
        ),
      ...eventFields,
    }),
    run: async (ctx, input) => {
      const calendars = await visibleCalendars(ctx.db, ctx.actor);
      const home = input.calendar
        ? calendarByRef(calendars, input.calendar)
        : calendars.find((row) => row.role === "owner");
      if (!home)
        return fail(`No calendar "${input.calendar}". Call list_calendars.`);
      const birthday = input.birthday ?? false;
      const birthYearKnown = birthday && (input.birthYearKnown ?? false);
      const allDay = birthday || (input.allDay ?? false);
      // A birthday without a known year is stored in the base year.
      const start =
        birthday && !birthYearKnown && isDayKey(input.start)
          ? `${BIRTHDAY_BASE_YEAR}${input.start.slice(4)}`
          : input.start;
      const times = parseTimes(start, birthday ? undefined : input.end, allDay);
      if ("error" in times) return fail(times.error!);
      const created = await createEvent(ctx.db, ctx.actor, {
        calendarId: home.id,
        kind: birthday ? "birthday" : "event",
        birthYearKnown,
        title: input.title,
        ...times,
        allDay,
        repeat: birthday ? "yearly" : (input.repeat ?? "none"),
        repeatUntil: birthday ? null : (input.repeatUntil ?? null),
        ...(birthday
          ? {}
          : {
              repeatEvery: input.repeatEvery,
              repeatWeekdays: input.repeatWeekdays,
              repeatCount: input.repeatCount,
            }),
        location: input.location ?? "",
        notes: input.notes ?? "",
      });
      return {
        text: `Created "${input.title}" in ${home.name}. Open ${dayUrl(ctx, keyOfUtc(times.startsAt))}`,
        data: { id: created.id },
      };
    },
  }),
  defineTool({
    name: "update_event",
    title: "Update event",
    description:
      "Changes an event. Give only what changes. For a repeating event it changes every occurrence. Give start and end together when the times change. Notes take Markdown, with - [ ] checkboxes; new notes replace the old ones, so keep the ticks from list_events.",
    write: true,
    input: z.object({
      event: z.uuid().describe("The event id from list_events."),
      calendar: calendarRef.optional(),
      start: instantOrDay.optional(),
      end: instantOrDay.optional(),
      ...eventFields,
      title: eventFields.title.optional(),
    }),
    run: async (ctx, input) => {
      const current = await getEvent(ctx.db, ctx.actor, input.event);
      const changes: Partial<EventFields> = {};
      if (input.calendar) {
        const target = calendarByRef(
          await visibleCalendars(ctx.db, ctx.actor),
          input.calendar,
        );
        if (!target)
          return fail(`No calendar "${input.calendar}". Call list_calendars.`);
        changes.calendarId = target.id;
      }
      const allDay = input.allDay ?? current.allDay;
      if (input.start || input.allDay !== undefined) {
        if (!input.start)
          return fail("Give start (and end) when allDay changes.");
        const times = parseTimes(input.start, input.end, allDay);
        if ("error" in times) return fail(times.error!);
        Object.assign(changes, times, { allDay });
      }
      if (input.title !== undefined) changes.title = input.title;
      if (input.repeat !== undefined) changes.repeat = input.repeat;
      if (input.repeatUntil !== undefined)
        changes.repeatUntil = input.repeatUntil;
      if (input.repeatEvery !== undefined)
        changes.repeatEvery = input.repeatEvery;
      if (input.repeatWeekdays !== undefined)
        changes.repeatWeekdays = input.repeatWeekdays;
      if (input.repeatCount !== undefined)
        changes.repeatCount = input.repeatCount;
      // One end replaces the other.
      if (input.repeatCount) changes.repeatUntil = null;
      if (input.repeatUntil) changes.repeatCount = null;
      if (input.repeat === "none") changes.repeatUntil = null;
      if (input.location !== undefined) changes.location = input.location;
      if (input.notes !== undefined) changes.notes = input.notes;
      await updateEvent(ctx.db, ctx.actor, input.event, changes);
      return { text: "Saved." };
    },
  }),
  defineTool({
    name: "delete_event",
    title: "Delete event",
    description:
      "Deletes an event. For a repeating event it deletes every occurrence.",
    write: true,
    input: z.object({ event: z.uuid() }),
    run: async (ctx, input) => {
      await deleteEvent(ctx.db, ctx.actor, input.event);
      return { text: "Deleted." };
    },
  }),
  defineTool({
    name: "create_calendar",
    title: "Create calendar",
    description:
      "Creates a calendar of the person's own. Only they see it until they share it.",
    write: true,
    input: z.object({
      name: z.string().trim().min(1).max(80),
      color: z
        .enum(memberColors.map((color) => color.id) as [string, ...string[]])
        .optional(),
    }),
    run: async (ctx, input) => {
      const color = (input.color ??
        "sky") as (typeof memberColors)[number]["id"];
      const created = await createCalendar(ctx.db, ctx.actor, {
        name: input.name,
        color,
      });
      return {
        text: `Created the calendar "${input.name}".`,
        data: { id: created.id },
      };
    },
  }),
  defineTool({
    name: "share_calendar",
    title: "Share calendar",
    description:
      "Shares one of the person's own calendars with one person. with is the e-mail of someone in one of the person's workspaces. access none stops sharing.",
    write: true,
    input: z.object({
      calendar: calendarRef,
      with: z.string().trim().min(1),
      access: z.enum(ACCESS_LEVELS),
    }),
    run: async (ctx, input) => {
      const calendars = await visibleCalendars(ctx.db, ctx.actor);
      const found = calendarByRef(
        calendars.filter((row) => row.role === "owner"),
        input.calendar,
      );
      if (!found)
        return fail(
          `You own no calendar "${input.calendar}". Call list_calendars.`,
        );
      const people = await peopleKnownTo(ctx.db, ctx.actor.userId);
      const person = people.find(
        (row) => row.email.toLowerCase() === input.with.toLowerCase(),
      );
      if (!person)
        return fail(
          `Nobody with the e-mail ${input.with} is in your workspaces.`,
        );
      await setShare(ctx.db, ctx.actor, found.id, person.userId, input.access);
      return {
        text: `${person.email} now has "${input.access}" on ${found.name}.`,
      };
    },
  }),
];
