import {
  groupCreateInput,
  groupRef,
  groupUpdateInput,
  personAddInput,
  personInviteInput,
  personRef,
  personUpdateInput,
} from "~/features/groups/server/inputs";
import {
  addPerson,
  createGroup,
  deleteGroup,
  listGroups,
  removePerson,
  updateGroup,
  updatePerson,
} from "~/features/groups/server/service";
import {
  claimInvites,
  invitePerson,
  joinGroup,
  resendInvite,
} from "~/features/invites/server/service";
import { peopleKnownTo } from "~/features/members/server/members";
import { createTRPCRouter, personProcedure } from "~/platform/trpc";

export const groupsRouter = createTRPCRouter({
  list: personProcedure.query(async ({ ctx }) => {
    await claimInvites(ctx.db, ctx.actor, ctx.user);
    return listGroups(ctx.db, ctx.actor);
  }),

  // People the viewer knows from their workspaces and groups, to link without an e-mail invite.
  members: personProcedure.query(({ ctx }) =>
    peopleKnownTo(ctx.db, ctx.actor.userId),
  ),

  create: personProcedure
    .input(groupCreateInput)
    .mutation(({ ctx, input }) => createGroup(ctx.db, ctx.actor, input)),

  update: personProcedure
    .input(groupUpdateInput)
    .mutation(({ ctx, input }) =>
      updateGroup(ctx.db, ctx.actor, input.groupId, input),
    ),

  delete: personProcedure
    .input(groupRef)
    .mutation(({ ctx, input }) =>
      deleteGroup(ctx.db, ctx.actor, input.groupId),
    ),

  addPerson: personProcedure
    .input(personAddInput)
    .mutation(({ ctx, input }) =>
      addPerson(ctx.db, ctx.actor, input.groupId, input),
    ),

  // Adds someone by e-mail and e-mails them an invite to the group.
  invitePerson: personProcedure
    .input(personInviteInput)
    .mutation(({ ctx, input }) =>
      invitePerson(ctx.db, ctx.actor, input.groupId, input),
    ),

  resendInvite: personProcedure
    .input(personRef)
    .mutation(({ ctx, input }) =>
      resendInvite(ctx.db, ctx.actor, input.personId),
    ),

  join: personProcedure
    .input(groupRef)
    .mutation(({ ctx, input }) => joinGroup(ctx.db, ctx.actor, input.groupId)),

  updatePerson: personProcedure
    .input(personUpdateInput)
    .mutation(({ ctx, input }) =>
      updatePerson(ctx.db, ctx.actor, input.personId, input),
    ),

  removePerson: personProcedure
    .input(personRef)
    .mutation(({ ctx, input }) =>
      removePerson(ctx.db, ctx.actor, input.personId),
    ),
});
