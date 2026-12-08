import { randomBytes } from "node:crypto";
import type { DocNode } from "~/features/pages/doc";
import { TRPCError } from "@trpc/server";
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { z } from "zod/v4";
import { docLinks } from "~/features/pages/doc";
import { planSchema } from "~/features/pages/plan";
import { page } from "~/features/pages/server/schema";
import {
  createPage,
  findPage,
  getPage,
  listPages,
  savePage,
  searchPages,
  setPlan,
} from "~/features/pages/server/service";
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

export const pagesRouter = createTRPCRouter({
  list: memberProcedure.query(async ({ ctx }) => ({
    now: new Date(),
    pages: await listPages(ctx.db, ctx.workspace.id),
  })),

  get: memberProcedure.input(pageInput).query(async ({ ctx, input }) => {
    const { page: found, backlinks } = await getPage(
      ctx.db,
      ctx.workspace.id,
      input.pageId,
    );
    return {
      page: {
        id: found.id,
        title: found.title,
        doc: found.doc,
        shareId: found.shareId,
        plan: found.plan,
        updatedAt: found.updatedAt,
      },
      backlinks,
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

  update: memberProcedure
    .input(
      pageInput.extend({
        title: z.string().max(200).optional(),
        doc: docSchema.optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      savePage(ctx.db, ctx.workspace.id, ctx.user.id, input.pageId, input),
    ),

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

  search: memberProcedure
    .input(z.object({ query: z.string().trim().min(1).max(100) }))
    .query(({ ctx, input }) =>
      searchPages(ctx.db, ctx.workspace.id, input.query),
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
