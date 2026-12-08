import { z } from "zod/v4";
import {
  addMember,
  createGroup,
  deleteGroup,
  getGroup,
  joinByInvite,
  leaveGroup,
  listGroups,
  previewInvite,
  removeMember,
  renameGroup,
  resetInviteLink,
} from "~/features/groups/server/service";
import {
  claimInvites,
  inviteByEmail,
  resendInvite,
} from "~/features/invites/server/service";
import { displayName, peopleKnownTo } from "~/features/members/server/members";
import { createTRPCRouter, personProcedure } from "~/platform/trpc";

const groupRef = z.object({ groupId: z.uuid() });
const memberRef = z.object({ memberId: z.uuid() });
const groupName = z.string().trim().min(1, "Give the group a name.").max(80);
const token = z.object({ token: z.string().min(10).max(64) });

export const groupsRouter = createTRPCRouter({
  list: personProcedure.query(async ({ ctx }) => {
    await claimInvites(ctx.db, ctx.actor, ctx.user);
    return listGroups(ctx.db, ctx.actor);
  }),

  get: personProcedure
    .input(groupRef)
    .query(({ ctx, input }) => getGroup(ctx.db, ctx.actor, input.groupId)),

  // People the viewer knows from their workspaces and groups, to add without an invite.
  // Names only: friends of friends do not see each other's e-mail.
  people: personProcedure.query(async ({ ctx }) =>
    (await peopleKnownTo(ctx.db, ctx.actor.userId))
      .filter((person) => person.userId !== ctx.actor.userId)
      .map((person) => ({ userId: person.userId, name: displayName(person) })),
  ),

  create: personProcedure
    .input(
      z.object({
        name: groupName,
        userIds: z.array(z.uuid()).max(99).optional(),
      }),
    )
    .mutation(({ ctx, input }) => createGroup(ctx.db, ctx.actor, input)),

  rename: personProcedure
    .input(groupRef.extend({ name: groupName }))
    .mutation(({ ctx, input }) =>
      renameGroup(ctx.db, ctx.actor, input.groupId, input.name),
    ),

  delete: personProcedure
    .input(groupRef)
    .mutation(({ ctx, input }) =>
      deleteGroup(ctx.db, ctx.actor, input.groupId),
    ),

  leave: personProcedure
    .input(groupRef)
    .mutation(({ ctx, input }) => leaveGroup(ctx.db, ctx.actor, input.groupId)),

  addMember: personProcedure
    .input(groupRef.extend({ userId: z.uuid() }))
    .mutation(({ ctx, input }) =>
      addMember(ctx.db, ctx.actor, input.groupId, input.userId),
    ),

  removeMember: personProcedure
    .input(memberRef)
    .mutation(({ ctx, input }) =>
      removeMember(ctx.db, ctx.actor, input.memberId),
    ),

  inviteByEmail: personProcedure
    .input(
      groupRef.extend({
        email: z.email("Enter a valid e-mail address.").max(254),
      }),
    )
    .mutation(({ ctx, input }) =>
      inviteByEmail(ctx.db, ctx.actor, input.groupId, input.email),
    ),

  resendInvite: personProcedure
    .input(memberRef)
    .mutation(({ ctx, input }) =>
      resendInvite(ctx.db, ctx.actor, input.memberId),
    ),

  resetInviteLink: personProcedure
    .input(groupRef)
    .mutation(({ ctx, input }) =>
      resetInviteLink(ctx.db, ctx.actor, input.groupId),
    ),

  invite: personProcedure
    .input(token)
    .query(({ ctx, input }) => previewInvite(ctx.db, ctx.actor, input.token)),

  join: personProcedure
    .input(token)
    .mutation(({ ctx, input }) => joinByInvite(ctx.db, ctx.actor, input.token)),
});
