import { z } from "zod/v4";
import { BRIDGE_SERVICES } from "~/features/bridges/bridge-services";
import {
  bridgeSetup,
  linkedPlaces,
  newTelegramCode,
  removeBot,
  unlinkChannel,
} from "~/features/bridges/server/service";
import { connectTelegram } from "~/features/bridges/server/telegram";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

const channelId = z.object({ channelId: z.uuid() });
const key = z.string().trim().min(1).max(200);

export const bridgesRouter = createTRPCRouter({
  places: memberProcedure
    .input(channelId)
    .query(({ ctx, input }) =>
      linkedPlaces(ctx.db, ctx.actor, input.channelId),
    ),
  setup: memberProcedure
    .input(channelId)
    .query(({ ctx, input }) => bridgeSetup(ctx.db, ctx.actor, input.channelId)),
  connectTelegram: memberProcedure
    .input(z.object({ token: key }))
    .mutation(async ({ ctx, input }) => {
      await connectTelegram(ctx.db, ctx.actor, input.token);
      return { ok: true };
    }),
  telegramCode: memberProcedure
    .input(channelId)
    .mutation(({ ctx, input }) =>
      newTelegramCode(ctx.db, ctx.actor, input.channelId),
    ),
  unlink: memberProcedure
    .input(z.object({ id: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      await unlinkChannel(ctx.db, ctx.actor, input.id);
      return { ok: true };
    }),
  removeBot: memberProcedure
    .input(z.object({ service: z.enum(BRIDGE_SERVICES) }))
    .mutation(async ({ ctx, input }) => {
      await removeBot(ctx.db, ctx.actor, input.service);
      return { ok: true };
    }),
});
