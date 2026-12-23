import { z } from "zod/v4";
import { RESULT_GROUP_NAMES } from "~/features/campaigns/campaign-status";
import { contentPartSchema } from "~/features/campaigns/content";
import {
  createCampaign,
  getCampaign,
  listCampaigns,
  listRecipients,
  moveCampaign,
  removeDraft,
  saveCampaign,
  scheduleCampaign,
  sendTest,
} from "~/features/campaigns/server/service";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

const id = z.object({ id: z.uuid() });
const oneLine = (max: number) =>
  z
    .string()
    .max(max)
    .refine((value) => !/\p{Cc}/u.test(value), "Line breaks do not fit here.");

export const campaignsRouter = createTRPCRouter({
  list: memberProcedure.query(({ ctx }) => listCampaigns(ctx.db, ctx.actor)),
  get: memberProcedure
    .input(id)
    .query(({ ctx, input }) => getCampaign(ctx.db, ctx.actor, input.id)),
  create: memberProcedure.mutation(({ ctx }) =>
    createCampaign(ctx.db, ctx.actor),
  ),
  save: memberProcedure
    .input(
      id.extend({
        subject: oneLine(300),
        previewText: oneLine(300),
        parts: z.array(contentPartSchema).max(100),
        tags: z.array(z.string().max(40)).max(50),
      }),
    )
    .mutation(({ ctx, input: { id: campaignId, ...content } }) =>
      saveCampaign(ctx.db, ctx.actor, campaignId, content),
    ),
  remove: memberProcedure
    .input(id)
    .mutation(({ ctx, input }) => removeDraft(ctx.db, ctx.actor, input.id)),
  schedule: memberProcedure
    .input(id.extend({ at: z.date().nullable() }))
    .mutation(({ ctx, input }) =>
      scheduleCampaign(ctx.db, ctx.actor, input.id, input.at),
    ),
  move: memberProcedure
    .input(id.extend({ move: z.enum(["unschedule", "pause", "resume"]) }))
    .mutation(({ ctx, input }) =>
      moveCampaign(ctx.db, ctx.actor, input.id, input.move),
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
