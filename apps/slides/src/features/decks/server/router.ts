import { randomBytes } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { z } from "zod/v4";
import { deckOp, MAX_IMAGE_BYTES } from "~/features/decks/deck";
import { deck } from "~/features/decks/server/schema";
import {
  applyOps,
  createDeck,
  findDeck,
  listDecks,
  putImage,
  removeDeck,
  renameDeck,
  searchDecks,
} from "~/features/decks/server/service";
import {
  createTRPCRouter,
  memberProcedure,
  publicProcedure,
} from "~/platform/trpc";

const deckInput = z.object({ deckId: z.uuid() });

const deckView = (found: typeof deck.$inferSelect) => ({
  id: found.id,
  title: found.title,
  slides: found.slides,
  look: found.look,
  revision: found.revision,
  shareId: found.shareId,
  updatedAt: found.updatedAt,
});

export const decksRouter = createTRPCRouter({
  list: memberProcedure.query(async ({ ctx }) => ({
    now: new Date(),
    decks: await listDecks(ctx.db, ctx.workspace.id),
  })),

  get: memberProcedure.input(deckInput).query(async ({ ctx, input }) => {
    const found = await findDeck(ctx.db, ctx.workspace.id, input.deckId);
    return { deck: deckView(found), now: new Date() };
  }),

  // An open editor asks this every few seconds. Null when nothing changed.
  changes: memberProcedure
    .input(deckInput.extend({ known: z.number().int() }))
    .query(async ({ ctx, input }) => {
      const [found] = await ctx.db
        .select({ revision: deck.revision, workspaceId: deck.workspaceId })
        .from(deck)
        .where(eq(deck.id, input.deckId));
      if (!found || found.workspaceId !== ctx.workspace.id) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Deck not found." });
      }
      if (found.revision === input.known) return null;
      return deckView(await findDeck(ctx.db, ctx.workspace.id, input.deckId));
    }),

  create: memberProcedure
    .input(z.object({ title: z.string().trim().max(200).default("") }))
    .mutation(({ ctx, input }) =>
      createDeck(ctx.db, ctx.workspace.id, ctx.user.id, input),
    ),

  save: memberProcedure
    .input(
      deckInput.extend({
        base: z.number().int(),
        ops: z.array(deckOp).min(1).max(500),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const result = await applyOps(
        ctx.db,
        ctx.workspace.id,
        ctx.user.id,
        input,
      );
      return {
        revision: result.revision,
        updatedAt: result.updatedAt,
        slides: result.state.slides.length,
        state: result.behind ? result.state : null,
      };
    }),

  rename: memberProcedure
    .input(deckInput.extend({ title: z.string().max(200) }))
    .mutation(({ ctx, input }) =>
      renameDeck(
        ctx.db,
        ctx.workspace.id,
        ctx.user.id,
        input.deckId,
        input.title,
      ),
    ),

  remove: memberProcedure
    .input(deckInput)
    .mutation(({ ctx, input }) =>
      removeDeck(ctx.db, ctx.workspace.id, input.deckId),
    ),

  search: memberProcedure
    .input(z.object({ query: z.string().trim().min(1).max(100) }))
    .query(({ ctx, input }) =>
      searchDecks(ctx.db, ctx.workspace.id, input.query),
    ),

  // SVG can carry scripts, so only raster pictures are taken.
  uploadImage: memberProcedure
    .input(
      deckInput.extend({
        dataUrl: z
          .string()
          .max(MAX_IMAGE_BYTES)
          .regex(/^data:image\/(png|jpeg|gif|webp);base64,[\w+/=]+$/),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await findDeck(ctx.db, ctx.workspace.id, input.deckId);
      const mimeType = input.dataUrl.slice(5, input.dataUrl.indexOf(";"));
      return {
        src: await putImage(ctx.db, input.deckId, {
          mimeType,
          dataUrl: input.dataUrl,
        }),
      };
    }),

  setShared: memberProcedure
    .input(deckInput.extend({ shared: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const found = await findDeck(ctx.db, ctx.workspace.id, input.deckId);
      if (input.shared === (found.shareId !== null)) return found.shareId;
      // A new token every time, so turning sharing off kills the old link for good.
      const shareId = input.shared
        ? randomBytes(18).toString("base64url")
        : null;
      await ctx.db.update(deck).set({ shareId }).where(eq(deck.id, found.id));
      return shareId;
    }),

  // The public presenter. Speaker notes stay private.
  shared: publicProcedure
    .input(z.object({ shareId: z.string().min(10).max(64) }))
    .query(async ({ ctx, input }) => {
      const [found] = await ctx.db
        .select()
        .from(deck)
        .where(eq(deck.shareId, input.shareId));
      if (!found) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Deck not found." });
      }
      return {
        title: found.title,
        slides: found.slides.map((slide) => ({ ...slide, notes: "" })),
        look: found.look,
        updatedAt: found.updatedAt,
      };
    }),
});
