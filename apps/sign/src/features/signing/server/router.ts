import { z } from "zod/v4";
import {
  pollSmartId,
  sendEmailCode,
  signingView,
  signWithEmail,
  startSmartId,
} from "~/features/signing/server/service";
import { SMART_ID_COUNTRIES } from "~/features/smart-id/server/client";
import { createTRPCRouter, publicProcedure } from "~/platform/trpc";

const token = z.string().max(100);

// The signer's page. The link token is the only key: no session needed.
export const signingRouter = createTRPCRouter({
  view: publicProcedure
    .input(z.object({ token }))
    .query(({ ctx, input }) => signingView(ctx.db, input.token)),
  startSmartId: publicProcedure
    .input(
      z.object({
        token,
        country: z.enum(SMART_ID_COUNTRIES),
        personalCode: z.string().max(40),
      }),
    )
    .mutation(({ ctx, input }) => startSmartId(ctx.db, input.token, input)),
  pollSmartId: publicProcedure
    .input(z.object({ token, attemptId: z.uuid() }))
    .mutation(({ ctx, input }) =>
      pollSmartId(ctx.db, input.token, input.attemptId, ctx.request),
    ),
  sendEmailCode: publicProcedure
    .input(z.object({ token }))
    .mutation(({ ctx, input }) => sendEmailCode(ctx.db, input.token)),
  signWithEmail: publicProcedure
    .input(
      z.object({ token, code: z.string().max(20), name: z.string().max(200) }),
    )
    .mutation(({ ctx, input }) =>
      signWithEmail(ctx.db, input.token, input, ctx.request),
    ),
});
