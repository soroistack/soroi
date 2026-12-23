import { z } from "zod/v4";
import { EVENT_KINDS } from "~/features/events/kind";
import {
  MAX_REPEAT_COUNT,
  MAX_REPEAT_EVERY,
  REPEATS,
} from "~/features/events/repeat";
import {
  agenda,
  checkNote,
  createEvent,
  deleteEvent,
  listEvents,
  listSeries,
  updateEvent,
} from "~/features/events/server/service";
import { isDayKey, isValidTimeZone } from "~/features/views/days";
import { createTRPCRouter, personProcedure } from "~/platform/trpc";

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
  // Optional, so an older phone or desktop app that does not know them keeps them on update.
  repeatEvery: z.number().int().min(1).max(MAX_REPEAT_EVERY).optional(),
  repeatWeekdays: z.array(z.number().int().min(1).max(7)).max(7).optional(),
  repeatCount: z
    .number()
    .int()
    .min(1)
    .max(MAX_REPEAT_COUNT)
    .nullable()
    .optional(),
  location: z.string().max(200),
  notes: z.string().max(5000),
});

export const eventsRouter = createTRPCRouter({
  agenda: personProcedure
    .input(
      z.object({
        start: dayKey,
        end: dayKey,
        timeZone: z.string().refine(isValidTimeZone, "Unknown time zone."),
      }),
    )
    .query(({ ctx, input }) => agenda(ctx.db, ctx.actor, input)),

  series: personProcedure
    .input(
      z.object({
        timeZone: z.string().refine(isValidTimeZone, "Unknown time zone."),
      }),
    )
    .query(({ ctx, input }) => listSeries(ctx.db, ctx.actor, input.timeZone)),

  all: personProcedure
    .input(z.object({ since: z.date() }))
    .query(({ ctx, input }) => listEvents(ctx.db, ctx.actor, input.since)),

  create: personProcedure
    // Older phone and desktop builds send no id.
    .input(fields.extend({ id: z.uuid().optional() }))
    .mutation(({ ctx, input }) => createEvent(ctx.db, ctx.actor, input)),

  update: personProcedure
    .input(
      fields.extend({
        eventId: z.uuid(),
        notes: fields.shape.notes.optional(),
      }),
    )
    .mutation(({ ctx, input: { eventId, ...changes } }) =>
      updateEvent(ctx.db, ctx.actor, eventId, changes),
    ),

  checkNote: personProcedure
    .input(
      z.object({
        eventId: z.uuid(),
        line: z.number().int().min(0),
        text: z.string().max(5000),
        done: z.boolean(),
      }),
    )
    .mutation(({ ctx, input: { eventId, ...input } }) =>
      checkNote(ctx.db, ctx.actor, eventId, input),
    ),

  remove: personProcedure
    .input(z.object({ eventId: z.uuid() }))
    .mutation(({ ctx, input }) =>
      deleteEvent(ctx.db, ctx.actor, input.eventId),
    ),
});
