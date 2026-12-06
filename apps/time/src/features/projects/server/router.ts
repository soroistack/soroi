import { z } from "zod/v4";
import { CURRENCIES, MAX_HOURLY_RATE } from "~/features/projects/money";
import { PROJECT_COLOR_IDS } from "~/features/projects/project-colors";
import {
  createClient,
  createProject,
  listCatalog,
  updateClient,
  updateProject,
} from "~/features/projects/server/service";
import {
  adminProcedure,
  createTRPCRouter,
  memberProcedure,
} from "~/platform/trpc";

const nameSchema = z.string().trim().min(1, "Give it a name.").max(120);
// Cents per hour in the client's currency. Null removes the price.
const rateSchema = z.number().int().min(0).max(MAX_HOURLY_RATE).nullable();
const currencySchema = z.enum(CURRENCIES);
const colorSchema = z.enum(PROJECT_COLOR_IDS as [string, ...string[]]);
const billPercentSchema = z
  .number()
  .int()
  .min(10, "Use a multiplier from 0.1 to 10.")
  .max(1000, "Use a multiplier from 0.1 to 10.");

export const projectsRouter = createTRPCRouter({
  list: memberProcedure.query(({ ctx }) => listCatalog(ctx.db, ctx.actor)),

  createClient: adminProcedure
    .input(
      z.object({
        name: nameSchema,
        hourlyRate: rateSchema.optional(),
        currency: currencySchema.optional(),
      }),
    )
    .mutation(({ ctx, input }) => createClient(ctx.db, ctx.actor, input)),

  updateClient: adminProcedure
    .input(
      z.object({
        clientId: z.uuid(),
        name: nameSchema.optional(),
        hourlyRate: rateSchema.optional(),
        currency: currencySchema.optional(),
        archived: z.boolean().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      updateClient(ctx.db, ctx.actor, input.clientId, input),
    ),

  createProject: adminProcedure
    .input(
      z.object({
        name: nameSchema,
        clientId: z.uuid().nullable().optional(),
        color: colorSchema.optional(),
        billPercent: billPercentSchema.optional(),
      }),
    )
    .mutation(({ ctx, input }) => createProject(ctx.db, ctx.actor, input)),

  updateProject: adminProcedure
    .input(
      z.object({
        projectId: z.uuid(),
        name: nameSchema.optional(),
        clientId: z.uuid().nullable().optional(),
        color: colorSchema.optional(),
        billPercent: billPercentSchema.optional(),
        archived: z.boolean().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      updateProject(ctx.db, ctx.actor, input.projectId, input),
    ),
});
