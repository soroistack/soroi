import { z } from "zod/v4";
import { ruleSchema } from "~/features/billing/server/router";
import {
  addDays,
  isDate,
  localDate,
  mondayOf,
  startOfDay,
} from "~/features/clock/zone";
import { applyFix, planFix } from "~/features/entries/server/fix-times";
import { entryTimes } from "~/features/entries/server/local-times";
import {
  createEntry,
  deleteEntry,
  entryHistory,
  listEntries,
  recentWork,
  runningEntry,
  setChecked,
  startTimer,
  stopTimer,
  updateEntry,
} from "~/features/entries/server/service";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

const dateSchema = z.string().refine(isDate, "Pick a date.");
const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 09:30.");
const descriptionSchema = z.string().trim().max(500);
const projectSchema = z.uuid().nullable();
const entryInput = z.object({ entryId: z.uuid() });
const fixInput = z.object({ week: dateSchema, rule: ruleSchema });

// The bounds of the week that has this day, in the person's zone.
function weekBounds(day: string, zone: string) {
  const monday = mondayOf(day);
  return {
    from: startOfDay(monday, zone),
    to: startOfDay(addDays(monday, 7), zone),
  };
}

export const entriesRouter = createTRPCRouter({
  // One person's week, Monday first. Default: the viewer's current week.
  week: memberProcedure
    .input(
      z.object({ week: dateSchema.optional(), userId: z.uuid().optional() }),
    )
    .query(async ({ ctx, input }) => {
      const zone = ctx.actor.timeZone;
      const monday = mondayOf(input.week ?? localDate(new Date(), zone));
      const entries = await listEntries(ctx.db, ctx.actor, {
        userId: input.userId,
        ...weekBounds(monday, zone),
      });
      return {
        monday,
        today: localDate(new Date(), zone),
        timeZone: zone,
        entries,
      };
    }),

  timer: memberProcedure.query(async ({ ctx }) => ({
    running: await runningEntry(ctx.db, ctx.actor),
    recent: await recentWork(ctx.db, ctx.actor),
  })),

  start: memberProcedure
    .input(
      z.object({
        description: descriptionSchema.optional(),
        projectId: projectSchema.optional(),
      }),
    )
    .mutation(({ ctx, input }) => startTimer(ctx.db, ctx.actor, input)),

  stop: memberProcedure.mutation(({ ctx }) => stopTimer(ctx.db, ctx.actor)),

  create: memberProcedure
    .input(
      z.object({
        id: z.uuid().optional(),
        userId: z.uuid().optional(),
        description: descriptionSchema,
        projectId: projectSchema,
        date: dateSchema,
        start: timeSchema,
        end: timeSchema,
      }),
    )
    .mutation(({ ctx, input }) => {
      const times = entryTimes(input, ctx.actor.timeZone);
      return createEntry(ctx.db, ctx.actor, {
        id: input.id,
        userId: input.userId,
        description: input.description,
        projectId: input.projectId,
        startedAt: times.startedAt,
        endedAt: times.endedAt!,
      });
    }),

  update: memberProcedure
    .input(
      entryInput.extend({
        description: descriptionSchema.optional(),
        projectId: projectSchema.optional(),
        // A running entry has no end. Give the date and both times to change when it ran.
        times: z
          .object({
            date: dateSchema,
            start: timeSchema,
            end: timeSchema.nullable(),
          })
          .optional(),
      }),
    )
    .mutation(({ ctx, input }) => {
      const times = input.times
        ? entryTimes(input.times, ctx.actor.timeZone)
        : {};
      return updateEntry(ctx.db, ctx.actor, input.entryId, {
        description: input.description,
        projectId: input.projectId,
        ...times,
      });
    }),

  delete: memberProcedure
    .input(entryInput)
    .mutation(({ ctx, input }) =>
      deleteEntry(ctx.db, ctx.actor, input.entryId),
    ),

  setChecked: memberProcedure
    .input(entryInput.extend({ checked: z.boolean() }))
    .mutation(({ ctx, input }) =>
      setChecked(ctx.db, ctx.actor, input.entryId, input.checked),
    ),

  // "Fix times": the actor's own entries of one week, made as long as their rule asks.
  fixPreview: memberProcedure.input(fixInput).query(({ ctx, input }) =>
    planFix(ctx.db, ctx.actor, {
      ...weekBounds(input.week, ctx.actor.timeZone),
      rule: input.rule,
    }),
  ),

  fixTimes: memberProcedure.input(fixInput).mutation(({ ctx, input }) =>
    applyFix(ctx.db, ctx.actor, {
      ...weekBounds(input.week, ctx.actor.timeZone),
      rule: input.rule,
    }),
  ),

  history: memberProcedure
    .input(entryInput)
    .query(({ ctx, input }) => entryHistory(ctx.db, ctx.actor, input.entryId)),
});
