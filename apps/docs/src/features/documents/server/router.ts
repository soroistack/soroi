import { randomBytes } from "node:crypto";
import type { DocNode } from "~/features/documents/doc";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { z } from "zod/v4";
import { bodyProblem } from "~/features/documents/body-check";
import { MAX_BODY_BYTES } from "~/features/documents/doc";
import { PAGE_SIZES } from "~/features/documents/page-setup";
import { document } from "~/features/documents/server/schema";
import {
  createDocument,
  findDocument,
  listDocuments,
  putDocument,
  removeDocument,
  saveDocument,
  searchDocuments,
} from "~/features/documents/server/service";
import {
  createTRPCRouter,
  memberProcedure,
  publicProcedure,
} from "~/platform/trpc";

const bodySchema = z
  .custom<DocNode>(
    (value) =>
      typeof value === "object" &&
      value !== null &&
      (value as DocNode).type === "doc",
    { message: "Not a document." },
  )
  .refine((body) => JSON.stringify(body).length <= MAX_BODY_BYTES, {
    message: "The document is too long.",
  })
  // A body the editor cannot open would show as an empty document.
  .refine((body) => bodyProblem(body) === null, {
    message: "The document has content the editor cannot show.",
  });

const documentInput = z.object({ documentId: z.uuid() });
const pageSize = z.enum(PAGE_SIZES);

export const documentsRouter = createTRPCRouter({
  list: memberProcedure.query(async ({ ctx }) => ({
    now: new Date(),
    documents: await listDocuments(ctx.db, ctx.workspace.id),
  })),

  get: memberProcedure.input(documentInput).query(async ({ ctx, input }) => {
    const found = await findDocument(
      ctx.db,
      ctx.workspace.id,
      input.documentId,
    );
    return {
      document: {
        id: found.id,
        title: found.title,
        body: found.body,
        pageSize: found.pageSize,
        shareId: found.shareId,
        updatedAt: found.updatedAt,
      },
      now: new Date(),
    };
  }),

  // A body comes with a .docx import.
  create: memberProcedure
    .input(
      z.object({
        id: z.uuid().optional(),
        title: z.string().trim().max(200).default(""),
        body: bodySchema.optional(),
        pageSize: pageSize.optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      createDocument(ctx.db, ctx.workspace.id, ctx.user.id, input),
    ),

  update: memberProcedure
    .input(
      documentInput.extend({
        title: z.string().max(200).optional(),
        body: bodySchema.optional(),
        pageSize: pageSize.optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      saveDocument(
        ctx.db,
        ctx.workspace.id,
        ctx.user.id,
        input.documentId,
        input,
      ),
    ),

  // The desktop app saves whole documents. See putDocument.
  put: memberProcedure
    .input(
      z.object({
        id: z.uuid(),
        title: z.string().max(200),
        body: bodySchema,
        pageSize,
        base: z.iso.datetime({ offset: true }).nullable(),
      }),
    )
    .mutation(({ ctx, input }) =>
      putDocument(ctx.db, ctx.workspace.id, ctx.user.id, input),
    ),

  remove: memberProcedure
    .input(documentInput)
    .mutation(({ ctx, input }) =>
      removeDocument(ctx.db, ctx.workspace.id, input.documentId),
    ),

  search: memberProcedure
    .input(z.object({ query: z.string().trim().min(1).max(100) }))
    .query(({ ctx, input }) =>
      searchDocuments(ctx.db, ctx.workspace.id, input.query),
    ),

  setShared: memberProcedure
    .input(documentInput.extend({ shared: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const found = await findDocument(
        ctx.db,
        ctx.workspace.id,
        input.documentId,
      );
      if (input.shared === (found.shareId !== null)) return found.shareId;
      // A new token every time, so turning sharing off kills the old link for good.
      const shareId = input.shared
        ? randomBytes(18).toString("base64url")
        : null;
      await ctx.db
        .update(document)
        .set({ shareId })
        .where(eq(document.id, found.id));
      return shareId;
    }),

  // The public read-only view.
  shared: publicProcedure
    .input(z.object({ shareId: z.string().min(10).max(64) }))
    .query(async ({ ctx, input }) => {
      const [found] = await ctx.db
        .select()
        .from(document)
        .where(eq(document.shareId, input.shareId));
      if (!found) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Document not found.",
        });
      }
      return {
        title: found.title,
        body: found.body,
        pageSize: found.pageSize,
        updatedAt: found.updatedAt,
      };
    }),
});
