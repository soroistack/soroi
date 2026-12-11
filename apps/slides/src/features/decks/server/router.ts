import { randomBytes } from "node:crypto";
import type { SceneElement } from "~/features/decks/scene";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { z } from "zod/v4";
import { MAX_FILE_BYTES, slideOrder } from "~/features/decks/scene";
import { deck } from "~/features/decks/server/schema";
import {
  createDeck,
  findDeck,
  getFiles,
  listDecks,
  putFiles,
  removeDeck,
  renameDeck,
  saveScene,
  searchDecks,
} from "~/features/decks/server/service";
import {
  createTRPCRouter,
  memberProcedure,
  publicProcedure,
} from "~/platform/trpc";

const elementSchema = z.custom<SceneElement>(
  (value) =>
    typeof value === "object" &&
    value !== null &&
    typeof (value as SceneElement).id === "string" &&
    typeof (value as SceneElement).type === "string",
  { message: "Not a drawing element." },
);

const deckInput = z.object({ deckId: z.uuid() });

// Excalidraw stores images as data URLs. SVG can carry scripts, so it is not taken.
const fileSchema = z.object({
  id: z.string().min(1).max(100),
  mimeType: z.enum(["image/png", "image/jpeg", "image/gif", "image/webp"]),
  dataURL: z
    .string()
    .max(MAX_FILE_BYTES)
    .regex(/^data:image\/(png|jpeg|gif|webp);base64,/),
});

export const decksRouter = createTRPCRouter({
  list: memberProcedure.query(async ({ ctx }) => ({
    now: new Date(),
    decks: await listDecks(ctx.db, ctx.workspace.id),
  })),

  get: memberProcedure.input(deckInput).query(async ({ ctx, input }) => {
    const found = await findDeck(ctx.db, ctx.workspace.id, input.deckId);
    return {
      deck: {
        id: found.id,
        title: found.title,
        elements: found.elements,
        slideOrder: slideOrder(found.elements, found.slideOrder),
        revision: found.revision,
        shareId: found.shareId,
        updatedAt: found.updatedAt,
      },
      now: new Date(),
    };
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
      const full = await findDeck(ctx.db, ctx.workspace.id, input.deckId);
      return {
        revision: full.revision,
        title: full.title,
        elements: full.elements,
        slideOrder: slideOrder(full.elements, full.slideOrder),
      };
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
        elements: z.array(elementSchema).max(20_000),
        slideOrder: z.array(z.string().max(100)).max(1000).optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      saveScene(ctx.db, ctx.workspace.id, ctx.user.id, input),
    ),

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

  files: memberProcedure
    .input(deckInput.extend({ ids: z.array(z.string().max(100)).max(500) }))
    .query(async ({ ctx, input }) => {
      await findDeck(ctx.db, ctx.workspace.id, input.deckId);
      return getFiles(ctx.db, input.deckId, input.ids);
    }),

  putFiles: memberProcedure
    .input(deckInput.extend({ files: z.array(fileSchema).min(1).max(20) }))
    .mutation(async ({ ctx, input }) => {
      await findDeck(ctx.db, ctx.workspace.id, input.deckId);
      await putFiles(ctx.db, input.deckId, input.files);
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

  // The public presenter. It gets every image of the deck at once.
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
        elements: found.elements.filter((element) => !element.isDeleted),
        slideOrder: slideOrder(found.elements, found.slideOrder),
        files: await getFiles(ctx.db, found.id),
        updatedAt: found.updatedAt,
      };
    }),
});
