import { z } from "zod/v4";
import { cleanupList } from "~/features/cleanup/server/service";
import { isDate, localDate, mondayOf } from "~/features/clock/zone";
import {
  createLock,
  listLocks,
  removeLock,
} from "~/features/locks/server/service";
import { hoursReport } from "~/features/report/server/service";
import { teamWeek } from "~/features/team/server/service";
import { adminProcedure, createTRPCRouter } from "~/platform/trpc";

const dateSchema = z.string().refine(isDate, "Pick a date.");
const periodSchema = z.object({ from: dateSchema, to: dateSchema });
export const reportClientSchema = z.union([
  z.literal("all"),
  z.literal("none"),
  z.uuid(),
]);

// The admin side: the team's week, the invoice export, the clean-up list and locked periods.
export const adminRouter = createTRPCRouter({
  team: adminProcedure
    .input(z.object({ week: dateSchema.optional() }))
    .query(({ ctx, input }) =>
      teamWeek(
        ctx.db,
        ctx.actor,
        mondayOf(input.week ?? localDate(new Date(), ctx.actor.timeZone)),
      ),
    ),

  hours: adminProcedure
    .input(periodSchema.extend({ client: reportClientSchema }))
    .query(({ ctx, input }) => hoursReport(ctx.db, ctx.actor, input)),

  cleanup: adminProcedure
    .input(periodSchema.extend({ userId: z.uuid().optional() }))
    .query(({ ctx, input }) => cleanupList(ctx.db, ctx.actor, input)),

  locks: adminProcedure.query(({ ctx }) => listLocks(ctx.db, ctx.actor)),

  lock: adminProcedure
    .input(
      periodSchema.extend({
        clientId: z.uuid().nullable(),
        note: z.string().trim().max(200).optional(),
      }),
    )
    .mutation(({ ctx, input }) => createLock(ctx.db, ctx.actor, input)),

  unlock: adminProcedure
    .input(z.object({ lockId: z.uuid() }))
    .mutation(({ ctx, input }) => removeLock(ctx.db, ctx.actor, input.lockId)),
});
