import {
  groupCreateInput,
  groupRef,
  groupUpdateInput,
  personAddInput,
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
import { workspaceMembers } from "~/features/members/server/members";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

export const groupsRouter = createTRPCRouter({
  list: memberProcedure.query(({ ctx }) => listGroups(ctx.db, ctx.actor)),

  // Workspace members, to add to a group as linked people.
  members: memberProcedure.query(({ ctx }) =>
    workspaceMembers(ctx.db, ctx.actor.workspaceId),
  ),

  create: memberProcedure
    .input(groupCreateInput)
    .mutation(({ ctx, input }) => createGroup(ctx.db, ctx.actor, input)),

  update: memberProcedure
    .input(groupUpdateInput)
    .mutation(({ ctx, input }) =>
      updateGroup(ctx.db, ctx.actor, input.groupId, input),
    ),

  delete: memberProcedure
    .input(groupRef)
    .mutation(({ ctx, input }) =>
      deleteGroup(ctx.db, ctx.actor, input.groupId),
    ),

  addPerson: memberProcedure
    .input(personAddInput)
    .mutation(({ ctx, input }) =>
      addPerson(ctx.db, ctx.actor, input.groupId, input),
    ),

  updatePerson: memberProcedure
    .input(personUpdateInput)
    .mutation(({ ctx, input }) =>
      updatePerson(ctx.db, ctx.actor, input.personId, input),
    ),

  removePerson: memberProcedure
    .input(personRef)
    .mutation(({ ctx, input }) =>
      removePerson(ctx.db, ctx.actor, input.personId),
    ),
});
