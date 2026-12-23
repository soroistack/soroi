import { z } from "zod/v4";
import {
  connectSend,
  getSettings,
  saveSender,
} from "~/features/settings/server/service";
import {
  adminProcedure,
  createTRPCRouter,
  memberProcedure,
} from "~/platform/trpc";

export const settingsRouter = createTRPCRouter({
  get: memberProcedure.query(({ ctx }) => getSettings(ctx.db, ctx.actor)),
  connect: adminProcedure
    .input(
      z.object({
        apiKey: z.string().min(1).max(200),
        webhookSecret: z
          .string()
          .trim()
          .regex(/^whsec_[A-Za-z0-9+/=]+$/, "The secret starts with whsec_."),
      }),
    )
    .mutation(({ ctx, input }) => connectSend(ctx.db, ctx.actor, input)),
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
        postalAddress: z.string().trim().max(500),
        accent: z.string().regex(/^#[0-9a-f]{6}$/i),
      }),
    )
    .mutation(({ ctx, input }) => saveSender(ctx.db, ctx.actor, input)),
});
