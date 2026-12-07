import { z } from "zod/v4";
import {
  getTaskSettings,
  setBacklogDays,
} from "~/features/tasks/server/service";
import { BACKLOG_DAY_CHOICES } from "~/features/tasks/tasks";
import { createTRPCRouter, userProcedure } from "~/platform/trpc";

// Settings belong to the person, not the workspace, so they follow them everywhere.
export const tasksRouter = createTRPCRouter({
  settings: userProcedure.query(({ ctx }) =>
    getTaskSettings(ctx.db, ctx.user.id),
  ),

  setBacklogDays: userProcedure
    .input(
      z.object({
        backlogDays: z
          .number()
          .int()
          .refine(
            (days) => BACKLOG_DAY_CHOICES.includes(days),
            "Pick a choice from the list.",
          ),
      }),
    )
    .mutation(({ ctx, input }) =>
      setBacklogDays(ctx.db, ctx.user.id, input.backlogDays),
    ),
});
