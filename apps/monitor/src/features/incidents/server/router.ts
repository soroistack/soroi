import { z } from "zod/v4";
import {
  editIncidentInput,
  newIncidentInput,
  postmortemInput,
  updateInput,
} from "~/features/incidents/incident-input";
import {
  createIncident,
  deleteIncident,
  editIncident,
  getIncident,
  listIncidents,
  postUpdate,
  savePostmortem,
} from "~/features/incidents/server/service";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

const byId = z.object({ id: z.uuid() });

export const incidentsRouter = createTRPCRouter({
  list: memberProcedure
    .input(z.object({ monitorId: z.uuid().optional() }).default({}))
    .query(({ ctx, input }) =>
      listIncidents(ctx.statusDb, ctx.actor, {
        monitorId: input.monitorId,
        limit: input.monitorId ? 10 : 200,
      }),
    ),
  get: memberProcedure
    .input(byId)
    .query(({ ctx, input }) => getIncident(ctx.statusDb, ctx.actor, input.id)),
  create: memberProcedure
    .input(newIncidentInput)
    .mutation(async ({ ctx, input }) => {
      const row = await createIncident(ctx.statusDb, ctx.actor, input);
      return { id: row.id };
    }),
  postUpdate: memberProcedure
    .input(byId.extend(updateInput.shape))
    .mutation(async ({ ctx, input }) => {
      await postUpdate(ctx.statusDb, ctx.actor, input.id, input);
    }),
  edit: memberProcedure
    .input(byId.extend({ values: editIncidentInput }))
    .mutation(async ({ ctx, input }) => {
      await editIncident(ctx.statusDb, ctx.actor, input.id, input.values);
    }),
  savePostmortem: memberProcedure
    .input(byId.extend({ markdown: postmortemInput }))
    .mutation(async ({ ctx, input }) => {
      await savePostmortem(ctx.statusDb, ctx.actor, input.id, input.markdown);
    }),
  remove: memberProcedure
    .input(byId)
    .mutation(({ ctx, input }) =>
      deleteIncident(ctx.statusDb, ctx.actor, input.id),
    ),
});
