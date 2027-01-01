import { z } from "zod/v4";
import {
  createMeeting,
  deleteMeeting,
  listMeetings,
  updateMeeting,
} from "~/features/meetings/server/service";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

const fields = z.object({
  title: z.string().max(120).default(""),
  startsAt: z.date().nullable().default(null),
  endsAt: z.date().nullable().default(null),
});

export const meetingsRouter = createTRPCRouter({
  list: memberProcedure.query(({ ctx }) => listMeetings(ctx.db, ctx.actor)),
  create: memberProcedure
    .input(fields.extend({ id: z.uuid().optional() }))
    .mutation(async ({ ctx, input: { id, ...values } }) => {
      const row = await createMeeting(ctx.db, ctx.actor, values, id);
      return { id: row.id, code: row.code };
    }),
  update: memberProcedure
    .input(fields.extend({ id: z.uuid() }))
    .mutation(({ ctx, input: { id, ...values } }) =>
      updateMeeting(ctx.db, ctx.actor, id, values),
    ),
  remove: memberProcedure
    .input(z.object({ id: z.uuid() }))
    .mutation(({ ctx, input }) => deleteMeeting(ctx.db, ctx.actor, input.id)),
});
