import { z } from "zod/v4";
import { eventToTask, taskToEvent } from "~/features/tasks/server/convert";
import {
  createNotesTask,
  notesTasks,
  setNotesPlan,
} from "~/features/tasks/server/notes-tasks";
import { isDayKey, isValidTimeZone } from "~/features/views/days";
import { createTRPCRouter, personProcedure } from "~/platform/trpc";

const dayKey = z.string().refine(isDayKey, "Use a date like 2026-12-04.");
const clock = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 09:30.");
const timeZone = z.string().refine(isValidTimeZone, "Unknown time zone.");
const when = z.object({
  date: dayKey,
  time: clock.nullable(),
  endDate: dayKey.nullable(),
  endTime: clock.nullable(),
});

export const tasksRouter = createTRPCRouter({
  // The dated Notes pages that end on `since` or later. The desktop app keeps this copy.
  all: personProcedure
    .input(z.object({ since: dayKey }))
    .query(({ ctx, input }) =>
      notesTasks(ctx.db, ctx.actor.userId, input.since, "9999-12-31"),
    ),
  create: personProcedure
    .input(
      z.object({
        workspaceId: z.uuid(),
        title: z.string().trim().min(1).max(200),
        when,
      }),
    )
    .mutation(({ ctx, input }) => createNotesTask(ctx.db, ctx.actor, input)),
  setPlan: personProcedure
    .input(
      z.object({
        pageId: z.uuid(),
        when: when.nullable(),
        done: z.boolean().nullable(),
      }),
    )
    .mutation(({ ctx, input }) =>
      setNotesPlan(ctx.db, ctx.actor, input.pageId, input),
    ),
  fromEvent: personProcedure
    .input(
      z.object({
        eventId: z.uuid(),
        workspaceId: z.uuid().optional(),
        timeZone,
      }),
    )
    .mutation(({ ctx, input }) => eventToTask(ctx.db, ctx.actor, input)),
  toEvent: personProcedure
    .input(z.object({ pageId: z.uuid(), calendarId: z.uuid(), timeZone }))
    .mutation(({ ctx, input }) => taskToEvent(ctx.db, ctx.actor, input)),
});
