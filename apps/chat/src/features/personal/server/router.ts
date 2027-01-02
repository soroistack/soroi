import { PERSONAL_SPACE } from "@soroi/suite/personal-space";
import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import { openChannel } from "~/features/channels/server/router";
import { audienceOf } from "~/features/channels/server/service";
import { publish } from "~/features/live/server/live-bus";
import { block, unblock } from "~/features/personal/server/blocks";
import {
  blockedPeople,
  contactIds,
  personalChats,
  personalNames,
} from "~/features/personal/server/chats";
import {
  answerInvite,
  createGroup,
  groupPeople,
  inviteToGroup,
  leaveGroup,
  MAX_GROUP,
  MAX_GROUP_NAME,
  receivedInvites,
  renameGroup,
} from "~/features/personal/server/groups";
import {
  acceptLink,
  answerRequest,
  makeLink,
  myLink,
  ownerOfEmail,
  readLink,
  receivedRequests,
  removeLink,
  requestChat,
  sentRequests,
  withdrawRequest,
} from "~/features/personal/server/requests";
import { env } from "~/platform/env";
import { createTRPCRouter, personalProcedure } from "~/platform/trpc";

const channelId = z.object({ channelId: z.uuid() });
const userIds = z.array(z.uuid()).max(MAX_GROUP);
const answer = z.enum(["accept", "decline", "block"]);
const code = z.object({ code: z.string().min(1).max(100) });

// Tells these people's open pages that their list of chats, requests or people changed.
function changed(audience: string[], id = "") {
  publish({
    workspaceId: PERSONAL_SPACE,
    channelId: id,
    audience,
    kind: "channel",
  });
}

/** The parts of the personal space that a workspace does not have, and its list of chats and people. */
export const personalRouter = {
  channels: createTRPCRouter({
    ...openChannel(personalProcedure),
    sidebar: personalProcedure.query(({ ctx }) =>
      personalChats(ctx.db, ctx.actor),
    ),
  }),
  members: createTRPCRouter({
    list: personalProcedure.query(({ ctx }) =>
      personalNames(ctx.db, ctx.actor),
    ),
  }),
  /** What waits for the person, for the count next to the workspace. It names nobody. */
  waiting: personalProcedure.query(async ({ ctx }) => {
    const { directs } = await personalChats(ctx.db, ctx.actor);
    const requests = await receivedRequests(ctx.db, ctx.actor, ctx.user);
    const invites = await receivedInvites(ctx.db, ctx.actor);
    const asked = requests.length + invites.length;
    return {
      asked,
      total: asked + directs.filter((chat) => chat.unread).length,
    };
  }),
  requests: createTRPCRouter({
    list: personalProcedure.query(async ({ ctx }) => ({
      received: await receivedRequests(ctx.db, ctx.actor, ctx.user),
      invites: await receivedInvites(ctx.db, ctx.actor),
      sent: await sentRequests(ctx.db, ctx.actor),
    })),
    send: personalProcedure
      .input(z.object({ email: z.string().trim().max(254).pipe(z.email()) }))
      .mutation(async ({ ctx, input }) => {
        const result = await requestChat(
          ctx.db,
          ctx.actor,
          ctx.user,
          input.email,
        );
        // Not awaited: the time of the answer must not tell whether the address has an account.
        if (!result.channelId)
          void ownerOfEmail(ctx.db, input.email)
            .then((id) => id && changed([id]))
            .catch((error: unknown) =>
              console.error("Could not announce a chat request", error),
            );
        return result;
      }),
    withdraw: personalProcedure
      .input(z.object({ id: z.uuid() }))
      .mutation(async ({ ctx, input }) => {
        await withdrawRequest(ctx.db, ctx.actor, input.id);
        return { ok: true };
      }),
    answer: personalProcedure
      .input(z.object({ id: z.uuid(), answer }))
      .mutation(async ({ ctx, input }) => {
        const { channelId: id, from } = await answerRequest(
          ctx.db,
          ctx.actor,
          ctx.user,
          input,
        );
        // The sender hears only a yes.
        changed(id ? [ctx.actor.userId, from] : [ctx.actor.userId]);
        return { channelId: id };
      }),
  }),
  link: createTRPCRouter({
    mine: personalProcedure.query(async ({ ctx }) => {
      const link = await myLink(ctx.db, ctx.actor);
      return (
        link && {
          url: `${env.BASE_URL}/personal/join?code=${link.code}`,
          expiresAt: link.expiresAt,
        }
      );
    }),
    make: personalProcedure.mutation(async ({ ctx }) => {
      await makeLink(ctx.db, ctx.actor);
      return { ok: true };
    }),
    remove: personalProcedure.mutation(async ({ ctx }) => {
      await removeLink(ctx.db, ctx.actor);
      return { ok: true };
    }),
    read: personalProcedure
      .input(code)
      .query(({ ctx, input }) => readLink(ctx.db, ctx.actor, input.code)),
    accept: personalProcedure.input(code).mutation(async ({ ctx, input }) => {
      const { channelId: id, from } = await acceptLink(
        ctx.db,
        ctx.actor,
        input.code,
      );
      changed([ctx.actor.userId, from]);
      return { channelId: id };
    }),
  }),
  groups: createTRPCRouter({
    contacts: personalProcedure.query(({ ctx }) =>
      contactIds(ctx.db, ctx.actor),
    ),
    create: personalProcedure
      .input(
        z.object({
          id: z.uuid().optional(),
          name: z.string().max(MAX_GROUP_NAME),
          userIds,
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const { id, invited } = await createGroup(ctx.db, ctx.actor, input);
        changed([ctx.actor.userId, ...invited]);
        return { channelId: id };
      }),
    people: personalProcedure
      .input(channelId)
      .query(({ ctx, input }) =>
        groupPeople(ctx.db, ctx.actor, input.channelId),
      ),
    invite: personalProcedure
      .input(channelId.extend({ userIds }))
      .mutation(async ({ ctx, input }) => {
        const invited = await inviteToGroup(ctx.db, ctx.actor, input);
        changed([ctx.actor.userId, ...invited]);
        return { ok: true };
      }),
    rename: personalProcedure
      .input(channelId.extend({ name: z.string().max(MAX_GROUP_NAME) }))
      .mutation(async ({ ctx, input }) => {
        const row = await renameGroup(ctx.db, ctx.actor, input);
        changed((await audienceOf(ctx.db, row))!, row.id);
        return { ok: true };
      }),
    answer: personalProcedure
      .input(channelId.extend({ answer }))
      .mutation(async ({ ctx, input }) => {
        const people = await answerInvite(ctx.db, ctx.actor, input);
        changed([ctx.actor.userId, ...people], input.channelId);
        return { ok: true };
      }),
    leave: personalProcedure
      .input(channelId)
      .mutation(async ({ ctx, input }) => {
        const rest = await leaveGroup(ctx.db, ctx.actor, input.channelId);
        changed([ctx.actor.userId, ...rest], input.channelId);
        return { ok: true };
      }),
  }),
  blocks: createTRPCRouter({
    list: personalProcedure.query(({ ctx }) =>
      blockedPeople(ctx.db, ctx.actor),
    ),
    add: personalProcedure
      .input(z.object({ userId: z.uuid() }))
      .mutation(async ({ ctx, input }) => {
        const people = await personalNames(ctx.db, ctx.actor);
        if (
          input.userId === ctx.actor.userId ||
          !people.some((person) => person.userId === input.userId)
        )
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "No such person.",
          });
        await block(ctx.db, ctx.actor, input.userId);
        // Only the person's own pages: the other one is not told.
        changed([ctx.actor.userId]);
        return { ok: true };
      }),
    remove: personalProcedure
      .input(z.object({ userId: z.uuid() }))
      .mutation(async ({ ctx, input }) => {
        await unblock(ctx.db, ctx.actor, input.userId);
        changed([ctx.actor.userId]);
        return { ok: true };
      }),
  }),
};
