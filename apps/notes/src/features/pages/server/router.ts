import { randomBytes } from "node:crypto";
import type { DocNode } from "~/features/pages/doc";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, ilike, inArray, isNotNull, or, sql } from "drizzle-orm";
import { z } from "zod/v4";
import { docLinks, docText, emptyDoc } from "~/features/pages/doc";
import { page, pageLink } from "~/features/pages/server/schema";
import {
  createTRPCRouter,
  memberProcedure,
  publicProcedure,
} from "~/platform/trpc";

// A doc of 2 MB is far above any real note. Images are stored apart, so they do not count.
const MAX_DOC_BYTES = 2_000_000;

const docSchema = z
  .custom<DocNode>(
    (value) =>
      typeof value === "object" &&
      value !== null &&
      (value as DocNode).type === "doc",
    { message: "Not a document." },
  )
  .refine((doc) => JSON.stringify(doc).length <= MAX_DOC_BYTES, {
    message: "The page is too long.",
  });

const pageInput = z.object({ pageId: z.uuid() });

// One row of the page list. The excerpt and the share flag show in the sidebar and on the index.
const summary = {
  id: page.id,
  title: page.title,
  excerpt: sql<string>`left(${page.text}, 160)`,
  shared: sql<boolean>`${page.shareId} is not null`,
  updatedAt: page.updatedAt,
};

async function findPage(db: DbOrTx, workspaceId: string, pageId: string) {
  const [found] = await db
    .select()
    .from(page)
    .where(and(eq(page.id, pageId), eq(page.workspaceId, workspaceId)));
  if (!found) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Page not found." });
  }
  return found;
}

// Keeps page_link equal to the links in the doc. Links to pages of other workspaces are dropped.
async function syncLinks(
  tx: DbOrTx,
  workspaceId: string,
  fromId: string,
  doc: DocNode,
) {
  await tx.delete(pageLink).where(eq(pageLink.fromId, fromId));
  const ids = docLinks(doc).filter((id) => id !== fromId);
  if (ids.length === 0) return;
  const targets = await tx
    .select({ id: page.id })
    .from(page)
    .where(and(eq(page.workspaceId, workspaceId), inArray(page.id, ids)));
  if (targets.length === 0) return;
  await tx
    .insert(pageLink)
    .values(targets.map((target) => ({ fromId, toId: target.id })));
}

export const pagesRouter = createTRPCRouter({
  list: memberProcedure.query(async ({ ctx }) => {
    const pages = await ctx.db
      .select(summary)
      .from(page)
      .where(eq(page.workspaceId, ctx.workspace.id))
      .orderBy(desc(page.updatedAt));
    return { now: new Date(), pages };
  }),

  get: memberProcedure.input(pageInput).query(async ({ ctx, input }) => {
    const found = await findPage(ctx.db, ctx.workspace.id, input.pageId);
    const backlinks = await ctx.db
      .select(summary)
      .from(pageLink)
      .innerJoin(page, eq(page.id, pageLink.fromId))
      .where(eq(pageLink.toId, found.id))
      .orderBy(desc(page.updatedAt));
    return {
      page: {
        id: found.id,
        title: found.title,
        doc: found.doc,
        shareId: found.shareId,
        updatedAt: found.updatedAt,
      },
      backlinks,
      now: new Date(),
    };
  }),

  create: memberProcedure
    .input(z.object({ title: z.string().trim().max(200).default("") }))
    .mutation(async ({ ctx, input }) => {
      const [created] = await ctx.db
        .insert(page)
        .values({
          workspaceId: ctx.workspace.id,
          title: input.title,
          doc: emptyDoc,
          createdBy: ctx.user.id,
          updatedBy: ctx.user.id,
        })
        .returning(summary);
      return created!;
    }),

  update: memberProcedure
    .input(
      pageInput.extend({
        title: z.string().max(200).optional(),
        doc: docSchema.optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      ctx.db.transaction(async (tx) => {
        await findPage(tx, ctx.workspace.id, input.pageId);
        if (input.doc) {
          await syncLinks(tx, ctx.workspace.id, input.pageId, input.doc);
        }
        const [saved] = await tx
          .update(page)
          .set({
            ...(input.title === undefined ? {} : { title: input.title }),
            ...(input.doc ? { doc: input.doc, text: docText(input.doc) } : {}),
            updatedBy: ctx.user.id,
            updatedAt: new Date(),
          })
          .where(eq(page.id, input.pageId))
          .returning(summary);
        return saved!;
      }),
    ),

  remove: memberProcedure.input(pageInput).mutation(async ({ ctx, input }) => {
    await findPage(ctx.db, ctx.workspace.id, input.pageId);
    await ctx.db.delete(page).where(eq(page.id, input.pageId));
  }),

  search: memberProcedure
    .input(z.object({ query: z.string().trim().min(1).max(100) }))
    .query(async ({ ctx, input }) => {
      const pattern = `%${input.query.replace(/[\\%_]/g, "\\$&")}%`;
      const rows = await ctx.db
        .select({ ...summary, text: page.text })
        .from(page)
        .where(
          and(
            eq(page.workspaceId, ctx.workspace.id),
            or(ilike(page.title, pattern), ilike(page.text, pattern)),
          ),
        )
        .orderBy(desc(page.updatedAt))
        .limit(20);
      const needle = input.query.toLowerCase();
      return rows.map(({ text, ...row }) => {
        const at = text.toLowerCase().indexOf(needle);
        const snippet =
          at === -1
            ? null
            : text.slice(Math.max(0, at - 30), at + 60).replace(/\s+/g, " ");
        return { ...row, snippet };
      });
    }),

  setShared: memberProcedure
    .input(pageInput.extend({ shared: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const found = await findPage(ctx.db, ctx.workspace.id, input.pageId);
      if (input.shared === (found.shareId !== null)) return found.shareId;
      // A new token every time, so turning sharing off kills the old link for good.
      const shareId = input.shared
        ? randomBytes(18).toString("base64url")
        : null;
      await ctx.db.update(page).set({ shareId }).where(eq(page.id, found.id));
      return shareId;
    }),

  // The public read-only view. Links to pages that are not shared show no title.
  shared: publicProcedure
    .input(z.object({ shareId: z.string().min(10).max(64) }))
    .query(async ({ ctx, input }) => {
      const [found] = await ctx.db
        .select()
        .from(page)
        .where(eq(page.shareId, input.shareId));
      if (!found) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Page not found." });
      }
      const ids = docLinks(found.doc);
      const linked =
        ids.length === 0
          ? []
          : await ctx.db
              .select({ id: page.id, title: page.title, shareId: page.shareId })
              .from(page)
              .where(
                and(
                  eq(page.workspaceId, found.workspaceId),
                  inArray(page.id, ids),
                  isNotNull(page.shareId),
                ),
              );
      return {
        title: found.title,
        doc: found.doc,
        updatedAt: found.updatedAt,
        links: linked,
      };
    }),
});
