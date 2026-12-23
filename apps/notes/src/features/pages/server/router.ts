import { randomBytes } from "node:crypto";
import type { DocNode } from "~/features/pages/doc";
import { TRPCError } from "@trpc/server";
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { z } from "zod/v4";
import { openPage, userName } from "~/features/access/server/service";
import { docLinks } from "~/features/pages/doc";
import { planSchema } from "~/features/pages/plan";
import { page } from "~/features/pages/server/schema";
import { openDoc, openTitle } from "~/features/pages/server/sealed-page";
import {
  createPage,
  backlinksOf,
  findPage,
  listPages,
  savePage,
  searchPages,
  setPlan,
} from "~/features/pages/server/service";
import { keys } from "~/platform/encryption";
import {
  createTRPCRouter,
  memberProcedure,
  publicProcedure,
  viewerProcedure,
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

export const pagesRouter = createTRPCRouter({
  // A person with only shared pages has no workspace, so no pages of their own.
  list: viewerProcedure.query(async ({ ctx }) => ({
    now: new Date(),
    pages: ctx.workspaceId ? await listPages(ctx.db, ctx.workspaceId) : [],
  })),

  // A guest gets no backlinks: they come from pages the guest cannot open.
  get: viewerProcedure.input(pageInput).query(async ({ ctx, input }) => {
    const opened = await openPage(
      ctx.db,
      ctx.user,
      ctx.workspaceId,
      input.pageId,
    );
    const found = opened.page;
    return {
      page: {
        id: found.id,
        title: openTitle(keys, found),
        doc: openDoc(keys, found),
        // The secret link stays with the workspace.
        shareId: opened.guest ? null : found.shareId,
        plan: found.plan,
        updatedAt: found.updatedAt,
      },
      guest: opened.guest,
      sharedBy: opened.invitedBy
        ? await userName(ctx.db, opened.invitedBy)
        : null,
      backlinks: opened.guest ? [] : await backlinksOf(ctx.db, found.id),
      now: new Date(),
    };
  }),

  // With a plan the page starts as a task or with a date, in one step. The browser sends its own
  // id, so it can open the new page before the server answers.
  create: memberProcedure
    .input(
      z.object({
        id: z.uuid().optional(),
        title: z.string().trim().max(200).default(""),
        plan: planSchema.nullable().default(null),
      }),
    )
    .mutation(({ ctx, input }) =>
      createPage(
        ctx.db,
        ctx.workspace.id,
        ctx.user.id,
        input.title,
        input.plan,
        input.id,
      ),
    ),

  // People the page is shared with edit it too.
  update: viewerProcedure
    .input(
      pageInput.extend({
        title: z.string().max(200).optional(),
        doc: docSchema.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { page: found } = await openPage(
        ctx.db,
        ctx.user,
        ctx.workspaceId,
        input.pageId,
      );
      return savePage(
        ctx.db,
        found.workspaceId,
        ctx.user.id,
        input.pageId,
        input,
      );
    }),

  // Saves at once, apart from the text autosave. Null removes the date and the task.
  setPlan: memberProcedure
    .input(pageInput.extend({ plan: planSchema.nullable() }))
    .mutation(({ ctx, input }) =>
      setPlan(ctx.db, ctx.workspace.id, ctx.user.id, input.pageId, input.plan),
    ),

  remove: memberProcedure.input(pageInput).mutation(async ({ ctx, input }) => {
    await findPage(ctx.db, ctx.workspace.id, input.pageId);
    await ctx.db.delete(page).where(eq(page.id, input.pageId));
  }),

  search: viewerProcedure
    .input(z.object({ query: z.string().trim().min(1).max(100) }))
    .query(({ ctx, input }) =>
      ctx.workspaceId ? searchPages(ctx.db, ctx.workspaceId, input.query) : [],
    ),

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
      const doc = openDoc(keys, found);
      const ids = docLinks(doc);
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
        title: openTitle(keys, found),
        doc,
        updatedAt: found.updatedAt,
        links: linked.map((row) => ({ ...row, title: openTitle(keys, row) })),
      };
    }),
});
