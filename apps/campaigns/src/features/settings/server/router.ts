import { z } from "zod/v4";
import { getSettings, saveSender } from "~/features/settings/server/service";
import {
  adminProcedure,
  createTRPCRouter,
  memberProcedure,
} from "~/platform/trpc";

export const settingsRouter = createTRPCRouter({
  get: memberProcedure.query(({ ctx }) => getSettings(ctx.db, ctx.actor)),
  saveSender: adminProcedure
    .input(
      z.object({
        fromName: z
          .string()
          .trim()
          .min(1)
          .max(100)
          .refine((value) => !/\p{Cc}/u.test(value)),
        fromAddress: z.string().max(320),
        replyTo: z.string().max(320),
        postalAddress: z.string().trim().min(1).max(500),
      }),
    )
    .mutation(({ ctx, input }) => saveSender(ctx.db, ctx.actor, input)),
});
