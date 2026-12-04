import { z } from "zod/v4";
import {
  deleteEntry,
  getGroup,
  restoreEntry,
  saveEntry,
} from "~/features/entries/server/service";
import { MAX_PEOPLE } from "~/features/groups/server/service";
import { MAX_AMOUNT } from "~/features/money/amount";
import { SPLIT_MODES } from "~/features/money/split";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

const minor = z.number().int().min(0).max(MAX_AMOUNT);
const entryRef = z.object({ entryId: z.uuid() });

export const entriesRouter = createTRPCRouter({
  group: memberProcedure
    .input(z.object({ groupId: z.uuid() }))
    .query(({ ctx, input }) => getGroup(ctx.db, ctx.actor, input.groupId)),

  save: memberProcedure
    .input(
      z.object({
        groupId: z.uuid(),
        entryId: z.uuid().optional(),
        kind: z.enum(["expense", "payment"]),
        title: z.string().max(200),
        amount: minor.min(1),
        day: z.iso.date(),
        note: z.string().max(2000).optional(),
        payers: z
          .array(z.object({ personId: z.uuid(), paid: minor }))
          .min(1)
          .max(MAX_PEOPLE),
        split: z.object({
          mode: z.enum(SPLIT_MODES),
          parts: z
            .array(
              z.object({
                personId: z.uuid(),
                value: z.number().min(0).max(MAX_AMOUNT),
              }),
            )
            .min(1)
            .max(MAX_PEOPLE),
        }),
      }),
    )
    .mutation(({ ctx, input }) => saveEntry(ctx.db, ctx.actor, input)),

  delete: memberProcedure
    .input(entryRef)
    .mutation(({ ctx, input }) =>
      deleteEntry(ctx.db, ctx.actor, input.entryId),
    ),

  restore: memberProcedure
    .input(entryRef)
    .mutation(({ ctx, input }) =>
      restoreEntry(ctx.db, ctx.actor, input.entryId),
    ),
});
