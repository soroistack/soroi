import { z } from "zod/v4";
import { searchThreads } from "~/features/search/server/search";
import { PLACES } from "~/features/threads/places";
import {
  createLabel,
  deleteLabel,
  deleteThreads,
  getThread,
  listLabels,
  listThreads,
  mailCounts,
  renameLabel,
  updateThreads,
} from "~/features/threads/server/service";
import {
  createTRPCRouter,
  mailboxesProcedure,
  mailboxProcedure,
} from "~/platform/trpc";

const cursor = z.object({ at: z.date(), id: z.uuid() });
const ids = z.array(z.uuid()).min(1).max(200);
const labelName = z.string().trim().min(1).max(100);

export const threadsRouter = createTRPCRouter({
  list: mailboxesProcedure
    .input(
      z.object({
        folder: z.enum([...PLACES, "sent"]),
        label: labelName.optional(),
        cursor: cursor.nullish(),
      }),
    )
    .query(({ ctx, input }) =>
      listThreads(ctx.db, ctx.mailboxes, {
        ...input,
        before: input.cursor ?? undefined,
      }),
    ),
  search: mailboxesProcedure
    .input(
      z.object({
        query: z.string().trim().min(1).max(300),
        cursor: cursor.nullish(),
      }),
    )
    .query(({ ctx, input }) =>
      searchThreads(
        ctx.db,
        ctx.mailboxes,
        input.query,
        input.cursor ?? undefined,
      ),
    ),
  counts: mailboxesProcedure.query(({ ctx }) =>
    mailCounts(ctx.db, ctx.mailboxes),
  ),
  get: mailboxesProcedure
    .input(z.object({ id: z.uuid() }))
    .query(({ ctx, input }) => getThread(ctx.db, ctx.mailboxes, input.id)),
  update: mailboxProcedure
    .input(
      z.object({
        ids,
        place: z.enum(PLACES).optional(),
        unread: z.boolean().optional(),
        addLabels: z.array(z.uuid()).max(50).optional(),
        removeLabels: z.array(z.uuid()).max(50).optional(),
      }),
    )
    .mutation(({ ctx, input }) => updateThreads(ctx.db, ctx.mailbox, input)),
  deleteForever: mailboxProcedure
    .input(z.object({ ids }))
    .mutation(({ ctx, input }) =>
      deleteThreads(ctx.db, ctx.mailbox, input.ids),
    ),
  labels: mailboxesProcedure.query(({ ctx }) =>
    listLabels(ctx.db, ctx.mailboxes),
  ),
  createLabel: mailboxProcedure
    .input(z.object({ name: labelName }))
    .mutation(({ ctx, input }) => createLabel(ctx.db, ctx.mailbox, input.name)),
  renameLabel: mailboxProcedure
    .input(z.object({ id: z.uuid(), name: labelName }))
    .mutation(({ ctx, input }) =>
      renameLabel(ctx.db, ctx.mailbox, input.id, input.name),
    ),
  deleteLabel: mailboxProcedure
    .input(z.object({ id: z.uuid() }))
    .mutation(({ ctx, input }) => deleteLabel(ctx.db, ctx.mailbox, input.id)),
});
