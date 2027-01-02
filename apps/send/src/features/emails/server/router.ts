import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import { isApiError } from "~/features/api/server/api-error";
import { listDomains } from "~/features/domains/server/service";
import { EMAIL_STATUSES } from "~/features/emails/email-status";
import { acceptEmails } from "~/features/emails/server/accept";
import { cancelQueued } from "~/features/emails/server/cancel";
import { emailInputSchema } from "~/features/emails/server/email-input";
import { getEmail, listEmails } from "~/features/emails/server/service";
import { memberEmail } from "~/features/members/server/members";
import {
  adminProcedure,
  createTRPCRouter,
  memberProcedure,
} from "~/platform/trpc";

export const emailsRouter = createTRPCRouter({
  list: memberProcedure
    .input(
      z.object({
        status: z.enum(EMAIL_STATUSES).optional(),
        query: z.string().max(200).optional(),
        cursor: z.uuid().nullish(),
      }),
    )
    .query(({ ctx, input }) =>
      listEmails(ctx.db, ctx.actor.workspaceId, {
        status: input.status,
        query: input.query,
        after: input.cursor ?? undefined,
      }),
    ),
  get: memberProcedure
    .input(z.object({ id: z.uuid() }))
    .query(({ ctx, input }) => getEmail(ctx.db, ctx.actor, input.id)),
  cancel: adminProcedure
    .input(z.object({ id: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      const ids = await cancelQueued(ctx.db, {
        emailId: input.id,
        workspaceId: ctx.actor.workspaceId,
      });
      if (!ids.length) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "The e-mail is on its way already.",
        });
      }
    }),
  // Goes only to the signed-in person, so nobody can mail strangers from the page.
  sendTest: adminProcedure
    .input(z.object({ domainId: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      const domains = await listDomains(ctx.db, ctx.actor);
      const from = domains.find((item) => item.id === input.domainId);
      if (!from?.confirmedAt) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Confirm the domain first.",
        });
      }
      try {
        const [id] = await acceptEmails(
          ctx.db,
          { workspaceId: ctx.actor.workspaceId, keyId: null },
          [
            emailInputSchema.parse({
              from: `Soroi Send <hello@${from.name}>`,
              to: await memberEmail(
                ctx.db,
                ctx.actor.workspaceId,
                ctx.actor.userId,
              ),
              subject: `Test e-mail from ${from.name}`,
              html: `<p>Hi!</p><p>This e-mail came from <b>${from.name}</b> through Soroi Send. The domain works.</p>`,
            }),
          ],
        );
        return { id: id! };
      } catch (error) {
        if (isApiError(error)) {
          throw new TRPCError({ code: "FORBIDDEN", message: error.message });
        }
        throw error;
      }
    }),
});
