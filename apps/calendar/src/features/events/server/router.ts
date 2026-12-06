import { z } from "zod/v4";
import { EVENT_KINDS } from "~/features/events/kind";
import { REPEATS } from "~/features/events/repeat";
import {
  agenda,
  createEvent,
  deleteEvent,
  listEvents,
  listSeries,
  updateEvent,
} from "~/features/events/server/service";
import { isDayKey, isValidTimeZone } from "~/features/views/days";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

const dayKey = z.string().refine(isDayKey, "Not a date.");

// The service checks the rules. This only checks the shapes.
const fields = z.object({
  calendarId: z.uuid(),
  kind: z.enum(EVENT_KINDS).default("event"),
  birthYearKnown: z.boolean().default(false),
  title: z.string().max(200),
  startsAt: z.date(),
  endsAt: z.date(),
  allDay: z.boolean(),
  repeat: z.enum(REPEATS),
  repeatUntil: dayKey.nullable(),
  location: z.string().max(200),
  notes: z.string().max(5000),
});

export const eventsRouter = createTRPCRouter({
  agenda: memberProcedure
    .input(
      z.object({
        start: dayKey,
        end: dayKey,
        timeZone: z.string().refine(isValidTimeZone, "Unknown time zone."),
      }),
    )
    .query(({ ctx, input }) => agenda(ctx.db, ctx.actor, input)),

  series: memberProcedure
    .input(
      z.object({
        timeZone: z.string().refine(isValidTimeZone, "Unknown time zone."),
      }),
    )
    .query(({ ctx, input }) => listSeries(ctx.db, ctx.actor, input.timeZone)),

  all: memberProcedure
    .input(z.object({ since: z.date() }))
    .query(({ ctx, input }) => listEvents(ctx.db, ctx.actor, input.since)),

  create: memberProcedure
    .input(fields)
    .mutation(({ ctx, input }) => createEvent(ctx.db, ctx.actor, input)),

  update: memberProcedure
    .input(fields.extend({ eventId: z.uuid() }))
    .mutation(({ ctx, input: { eventId, ...changes } }) =>
      updateEvent(ctx.db, ctx.actor, eventId, changes),
    ),

  remove: memberProcedure
    .input(z.object({ eventId: z.uuid() }))
    .mutation(({ ctx, input }) =>
      deleteEvent(ctx.db, ctx.actor, input.eventId),
    ),
});
