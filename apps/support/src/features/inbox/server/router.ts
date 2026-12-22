import { z } from "zod/v4";
import { emailReady } from "~/features/email/server/mailer";
import {
  ensureInbox,
  inboxView,
  updateInbox,
} from "~/features/inbox/server/service";
import { publish } from "~/features/live/server/live-bus";
import { env } from "~/platform/env";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

export const inboxRouter = createTRPCRouter({
  get: memberProcedure.query(async ({ ctx }) => {
    const row = await ensureInbox(
      ctx.db,
      ctx.actor.workspaceId,
      ctx.user.email,
    );
    return {
      ...inboxView(row),
      emailOut: emailReady,
      emailIn: Boolean(env.RESEND_WEBHOOK_SECRET && env.RESEND_API_KEY),
    };
  }),
  update: memberProcedure
    .input(
      z.object({
        name: z.string().min(1).max(80).optional(),
        greeting: z.string().min(1).max(300).optional(),
        emailName: z.string().max(40).optional(),
        notifyEmail: z.email().max(320).nullable().optional().or(z.literal("")),
        allowedOrigins: z.array(z.string().max(300)).max(50).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const row = await updateInbox(ctx.db, ctx.actor.workspaceId, {
        ...input,
        notifyEmail: input.notifyEmail === "" ? null : input.notifyEmail,
      });
      publish({
        workspaceId: row.workspaceId,
        conversationId: "",
        number: 0,
        visitorHash: null,
        kind: "inbox",
      });
      return inboxView(row);
    }),
});
