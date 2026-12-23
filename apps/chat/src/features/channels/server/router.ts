import type { SpaceProcedure } from "~/platform/trpc";
import { z } from "zod/v4";
import {
  browseChannels,
  createChannel,
  getChannel,
  joinChannel,
  leaveChannel,
  markRead,
  openDirect,
  sidebar,
  unreadChannelCounts,
  updateChannel,
} from "~/features/channels/server/service";
import { publish } from "~/features/live/server/live-bus";
import { auth } from "~/platform/auth";
import {
  createTRPCRouter,
  memberProcedure,
  userProcedure,
} from "~/platform/trpc";

const channelId = z.object({ channelId: z.uuid() });

/** What a chat page needs in both spaces. */
export const openChannel = (procedure: SpaceProcedure) => ({
  get: procedure
    .input(channelId)
    .query(({ ctx, input }) => getChannel(ctx.db, ctx.actor, input.channelId)),
  markRead: procedure
    .input(channelId.extend({ seq: z.number().int().nonnegative() }))
    .mutation(async ({ ctx, input }) => {
      await markRead(ctx.db, ctx.actor, input.channelId, input.seq);
      // The person's other tabs update their unread state.
      publish({
        workspaceId: ctx.actor.workspaceId,
        channelId: input.channelId,
        audience: [ctx.actor.userId],
        kind: "read",
      });
      return { ok: true };
    }),
});

export const channelsRouter = createTRPCRouter({
  ...openChannel(memberProcedure),
  sidebar: memberProcedure.query(({ ctx }) => sidebar(ctx.db, ctx.actor)),
  // The header shows it in personal chats too, also to a person without a workspace.
  // The list has every workspace of a browser session, and only its own one for a phone's token.
  unreadByWorkspace: userProcedure.query(async ({ ctx }) => {
    const mine = await auth.workspaces.list();
    return unreadChannelCounts(
      ctx.db,
      ctx.user.id,
      mine.map((row) => row.workspace.id),
    );
  }),
  browse: memberProcedure.query(({ ctx }) => browseChannels(ctx.db, ctx.actor)),
  create: memberProcedure
    .input(
      z.object({
        name: z.string().max(80),
        topic: z.string().max(250).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const row = await createChannel(ctx.db, ctx.actor, input);
      publish({
        workspaceId: ctx.actor.workspaceId,
        channelId: row.id,
        audience: null,
        kind: "channel",
      });
      return { id: row.id };
    }),
  update: memberProcedure
    .input(
      channelId.extend({
        name: z.string().max(80).optional(),
        topic: z.string().max(250).optional(),
        archived: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { channelId: id, ...changes } = input;
      const row = await updateChannel(ctx.db, ctx.actor, id, changes);
      publish({
        workspaceId: ctx.actor.workspaceId,
        channelId: row.id,
        audience: null,
        kind: "channel",
      });
      return { id: row.id };
    }),
  join: memberProcedure.input(channelId).mutation(async ({ ctx, input }) => {
    await joinChannel(ctx.db, ctx.actor, input.channelId);
    return { ok: true };
  }),
  leave: memberProcedure.input(channelId).mutation(async ({ ctx, input }) => {
    await leaveChannel(ctx.db, ctx.actor, input.channelId);
    return { ok: true };
  }),
  openDirect: memberProcedure
    .input(z.object({ userId: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      const row = await openDirect(ctx.db, ctx.actor, input.userId);
      publish({
        workspaceId: ctx.actor.workspaceId,
        channelId: row.id,
        audience: row.directKey!.split(":"),
        kind: "channel",
      });
      return { id: row.id };
    }),
});
