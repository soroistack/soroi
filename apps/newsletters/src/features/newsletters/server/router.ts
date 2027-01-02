import { z } from "zod/v4";
import { RESULT_GROUP_NAMES } from "~/features/newsletters/newsletter-status";
import { oneLine } from "~/features/newsletters/one-line";
import {
  changeDraft,
  getNewsletter,
  listNewsletters,
  listRecipients,
  moveNewsletter,
  removeDraft,
  scheduleNewsletter,
  sendTest,
} from "~/features/newsletters/server/service";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

const id = z.object({ id: z.uuid() });
const seen = id.extend({ revision: z.number().int() });
const tags = z.array(z.string().max(40)).max(50);

export const newslettersRouter = createTRPCRouter({
  list: memberProcedure.query(({ ctx }) => listNewsletters(ctx.db, ctx.actor)),
  get: memberProcedure
    .input(id)
    .query(({ ctx, input }) => getNewsletter(ctx.db, ctx.actor, input.id)),
  save: memberProcedure
    .input(
      seen.extend({
        subject: oneLine.optional(),
        previewText: oneLine.optional(),
        texts: z.record(z.string(), z.string().max(20_000)).optional(),
      }),
    )
    .mutation(({ ctx, input: { id: newsletterId, revision, ...change } }) =>
      changeDraft(ctx.db, ctx.actor, newsletterId, revision, change),
    ),
  remove: memberProcedure
    .input(id)
    .mutation(({ ctx, input }) => removeDraft(ctx.db, ctx.actor, input.id)),
  schedule: memberProcedure
    .input(seen.extend({ tags, at: z.date().nullable() }))
    .mutation(({ ctx, input }) => scheduleNewsletter(ctx.db, ctx.actor, input)),
  move: memberProcedure
    .input(id.extend({ move: z.enum(["unschedule", "pause", "resume"]) }))
    .mutation(({ ctx, input }) =>
      moveNewsletter(ctx.db, ctx.actor, input.id, input.move),
    ),
  sendTest: memberProcedure
    .input(id.extend({ to: z.string().max(320) }))
    .mutation(({ ctx, input }) =>
      sendTest(ctx.db, ctx.actor, { ...input, ownAddress: ctx.user.email }),
    ),
  recipients: memberProcedure
    .input(
      id.extend({
        group: z.enum([...RESULT_GROUP_NAMES, "unsubscribed"]).optional(),
        query: z.string().max(200).optional(),
      }),
    )
    .query(({ ctx, input }) => listRecipients(ctx.db, ctx.actor, input)),
});
