import { z } from "zod/v4";
import { sendToEveryone } from "~/features/documents/server/outputs";
import {
  addSigner,
  deleteDocument,
  getDocument,
  inviteAgain,
  listDocuments,
  ownDocument,
  removeSigner,
  renameDocument,
  signerForOwner,
} from "~/features/documents/server/service";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

const documentId = z.object({ documentId: z.string() });
const signerRef = z.object({ documentId: z.string(), signerId: z.string() });

export const documentsRouter = createTRPCRouter({
  list: memberProcedure.query(({ ctx }) => listDocuments(ctx.db, ctx.owner)),
  get: memberProcedure
    .input(documentId)
    .query(({ ctx, input }) =>
      getDocument(ctx.db, ctx.owner, input.documentId),
    ),
  rename: memberProcedure
    .input(z.object({ documentId: z.string(), title: z.string().max(200) }))
    .mutation(({ ctx, input }) =>
      renameDocument(ctx.db, ctx.owner, input.documentId, input.title),
    ),
  delete: memberProcedure
    .input(documentId)
    .mutation(({ ctx, input }) =>
      deleteDocument(ctx.db, ctx.owner, input.documentId),
    ),
  addSigner: memberProcedure
    .input(
      z.object({
        documentId: z.string(),
        name: z.string().max(200),
        email: z.string().max(320),
        invite: z.boolean(),
      }),
    )
    .mutation(({ ctx, input }) => addSigner(ctx.db, ctx.owner, input)),
  inviteAgain: memberProcedure
    .input(signerRef)
    .mutation(({ ctx, input }) =>
      inviteAgain(ctx.db, ctx.owner, input.documentId, input.signerId),
    ),
  removeSigner: memberProcedure
    .input(signerRef)
    .mutation(({ ctx, input }) =>
      removeSigner(ctx.db, ctx.owner, input.documentId, input.signerId),
    ),
  signMyself: memberProcedure
    .input(documentId)
    .mutation(({ ctx, input }) =>
      signerForOwner(ctx.db, ctx.owner, input.documentId),
    ),
  sendToEveryone: memberProcedure
    .input(documentId)
    .mutation(async ({ ctx, input }) => {
      const doc = await ownDocument(ctx.db, ctx.owner, input.documentId);
      return sendToEveryone(ctx.db, doc, ctx.owner.email);
    }),
});
