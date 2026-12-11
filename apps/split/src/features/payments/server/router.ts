import { z } from "zod/v4";
import { METHOD_KINDS } from "~/features/payments/pay-details";
import {
  detailsFor,
  getMine,
  removeMethod,
  requestDetails,
  saveMethod,
  setDefaultMethod,
  setGroupMethod,
} from "~/features/payments/server/service";
import { createTRPCRouter, personProcedure } from "~/platform/trpc";

const methodRef = z.object({ id: z.uuid() });
const groupPerson = z.object({ groupId: z.uuid(), personId: z.uuid() });

export const paymentsRouter = createTRPCRouter({
  // The viewer's own methods in full, recent changes and open requests.
  mine: personProcedure.query(({ ctx }) => getMine(ctx.db, ctx.actor)),

  save: personProcedure
    .input(
      z.object({
        id: z.uuid().optional(),
        kind: z.enum(METHOD_KINDS),
        value: z.string().max(200),
        holder: z.string().max(200).optional(),
        isDefault: z.boolean().optional(),
      }),
    )
    .mutation(({ ctx, input }) => saveMethod(ctx.db, ctx.actor, input)),

  remove: personProcedure
    .input(methodRef)
    .mutation(({ ctx, input }) => removeMethod(ctx.db, ctx.actor, input.id)),

  setDefault: personProcedure
    .input(methodRef)
    .mutation(({ ctx, input }) =>
      setDefaultMethod(ctx.db, ctx.actor, input.id),
    ),

  // Which of the viewer's methods one group sees. null shows all of them.
  setGroupMethod: personProcedure
    .input(z.object({ groupId: z.uuid(), methodId: z.uuid().nullable() }))
    .mutation(({ ctx, input }) =>
      setGroupMethod(ctx.db, ctx.actor, input.groupId, input.methodId),
    ),

  // Full details of someone in a shared group, for the pay screen.
  details: personProcedure
    .input(groupPerson)
    .query(({ ctx, input }) =>
      detailsFor(ctx.db, ctx.actor, input.groupId, input.personId),
    ),

  request: personProcedure
    .input(groupPerson)
    .mutation(({ ctx, input }) =>
      requestDetails(ctx.db, ctx.actor, input.groupId, input.personId),
    ),
});
