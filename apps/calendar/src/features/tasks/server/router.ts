import { z } from "zod/v4";
import {
  createNotesTask,
  setNotesPlan,
} from "~/features/tasks/server/notes-tasks";
import { isDayKey } from "~/features/views/days";
import { createTRPCRouter, personProcedure } from "~/platform/trpc";

const dayKey = z.string().refine(isDayKey, "Use a date like 2026-12-04.");
const clock = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 09:30.");
const when = z.object({
  date: dayKey,
  time: clock.nullable(),
  endDate: dayKey.nullable(),
  endTime: clock.nullable(),
});

export const tasksRouter = createTRPCRouter({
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
});
