import { z } from "zod/v4";
import { MONTH } from "~/features/calendar/month-search";
import { calendarMonth } from "~/features/calendar/server/service";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

export const calendarRouter = createTRPCRouter({
  month: memberProcedure
    .input(z.object({ month: MONTH.optional() }))
    .query(({ ctx, input }) =>
      calendarMonth(ctx.db, ctx.workspace.id, input.month),
    ),
});
