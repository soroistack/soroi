import { z } from "zod/v4";
import {
  addPerson,
  createGroup,
  deleteGroup,
  listGroups,
  MAX_PEOPLE,
  removePerson,
  updateGroup,
  updatePerson,
} from "~/features/groups/server/service";
import { workspaceMembers } from "~/features/members/server/members";
import { CURRENCIES } from "~/features/money/amount";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

const currency = z.enum(CURRENCIES);
const personInput = z.object({
  name: z.string().trim().min(1, "Give the person a name.").max(80),
  userId: z.uuid().nullish(),
});
const groupInput = z.object({ groupId: z.uuid() });
const personRef = z.object({ personId: z.uuid() });

export const groupsRouter = createTRPCRouter({
  list: memberProcedure.query(({ ctx }) => listGroups(ctx.db, ctx.actor)),

  // Workspace members, to add to a group as linked people.
  members: memberProcedure.query(({ ctx }) =>
    workspaceMembers(ctx.db, ctx.actor.workspaceId),
  ),

  create: memberProcedure
    .input(
      z.object({
        name: z.string().max(120),
        currency,
        people: z.array(personInput).max(MAX_PEOPLE),
      }),
    )
    .mutation(({ ctx, input }) => createGroup(ctx.db, ctx.actor, input)),

  update: memberProcedure
    .input(
      groupInput.extend({
        name: z.string().max(120).optional(),
        currency: currency.optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      updateGroup(ctx.db, ctx.actor, input.groupId, input),
    ),

  delete: memberProcedure
    .input(groupInput)
    .mutation(({ ctx, input }) =>
      deleteGroup(ctx.db, ctx.actor, input.groupId),
    ),

  addPerson: memberProcedure
    .input(groupInput.extend(personInput.shape))
    .mutation(({ ctx, input }) =>
      addPerson(ctx.db, ctx.actor, input.groupId, input),
    ),

  updatePerson: memberProcedure
    .input(
      personRef.extend({
        name: personInput.shape.name.optional(),
        userId: z.uuid().nullish(),
      }),
    )
    .mutation(({ ctx, input }) =>
      updatePerson(ctx.db, ctx.actor, input.personId, input),
    ),

  removePerson: memberProcedure
    .input(personRef)
    .mutation(({ ctx, input }) =>
      removePerson(ctx.db, ctx.actor, input.personId),
    ),
});
