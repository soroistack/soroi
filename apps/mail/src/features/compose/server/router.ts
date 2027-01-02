import { z } from "zod/v4";
import {
  createDraft,
  deleteDraft,
  getDraft,
  listDrafts,
  removeDraftFile,
  saveDraft,
  sendDraft,
} from "~/features/compose/server/service";
import { ownMailbox } from "~/features/mailbox/server/service";
import {
  createTRPCRouter,
  mailboxesProcedure,
  mailboxProcedure,
} from "~/platform/trpc";

const id = z.object({ id: z.uuid() });
const line = z.string().max(20_000);

export const draftContent = z.object({
  to: line,
  cc: line,
  bcc: line,
  subject: z.string().max(1000),
  text: z.string().max(500_000),
});

const saved = id.extend({ content: draftContent, from: z.number().int() });

export const draftsRouter = createTRPCRouter({
  list: mailboxesProcedure.query(({ ctx }) =>
    listDrafts(ctx.db, ctx.mailboxes),
  ),
  get: mailboxesProcedure
    .input(id)
    .query(({ ctx, input }) => getDraft(ctx.db, ctx.mailboxes, input.id)),
  create: mailboxProcedure
    .input(
      z.object({
        mode: z.enum(["reply", "replyAll", "forward"]).optional(),
        messageId: z.uuid().optional(),
        timeZone: z.string().max(100).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => ({
      id: await createDraft(ctx.db, ctx.mailbox, input),
    })),
  save: mailboxProcedure
    .input(saved)
    .mutation(async ({ ctx, input }) =>
      saveDraft(
        ctx.db,
        ctx.mailbox,
        input.id,
        input.content,
        await ownMailbox(ctx.db, ctx.user, input.from),
      ),
    ),
  delete: mailboxProcedure
    .input(id)
    .mutation(({ ctx, input }) => deleteDraft(ctx.db, ctx.mailbox, input.id)),
  removeFile: mailboxProcedure
    .input(id.extend({ fileId: z.uuid() }))
    .mutation(({ ctx, input }) =>
      removeDraftFile(ctx.db, ctx.mailbox, input.id, input.fileId),
    ),
  send: mailboxProcedure.input(saved).mutation(async ({ ctx, input }) => {
    const sender = await ownMailbox(ctx.db, ctx.user, input.from);
    await saveDraft(ctx.db, ctx.mailbox, input.id, input.content, sender);
    return sendDraft(ctx.db, ctx.mailbox, input.id);
  }),
});
