import type { DeckOp, DeckState, Slide } from "~/features/decks/deck";
import type { RuleNote } from "~/features/decks/rules";
import type { DeckSummary } from "~/features/decks/server/service";
import type { DbOrTx } from "~/platform/db";
import { z } from "zod/v4";
import {
  ACCENTS,
  applyOp,
  deckTitle,
  DEFAULT_LOOK,
  slideHeadline,
  slideId,
  slideSchema,
} from "~/features/decks/deck";
import { checkDeck, checkSlide, formatNotes } from "~/features/decks/rules";
import {
  applyOps,
  createDeck,
  findDeck,
  listDecks,
  removeDeck,
  renameDeck,
  searchDecks,
} from "~/features/decks/server/service";
import { DESIGN_GUIDE } from "~/features/mcp/server/design-guide";

// The person and agent behind one MCP call, from Account's relay token.
export interface McpActor {
  userId: string;
  workspaceId: string;
  canWrite: boolean;
}

export interface ToolContext {
  db: DbOrTx;
  actor: McpActor;
  baseUrl: string;
}

export interface ToolOutput {
  text: string;
  data?: unknown;
  isError?: boolean;
}

// Method syntax keeps the input parameter bivariant, so typed tools fit in one list.
export interface McpTool<TInput = unknown> {
  name: string;
  title: string;
  description: string;
  write: boolean;
  input: z.ZodType<TInput>;
  run(ctx: ToolContext, input: TInput): Promise<ToolOutput>;
}

function defineTool<TInput>(tool: McpTool<TInput>) {
  return tool as McpTool;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

const fail = (text: string): ToolOutput => ({ isError: true, text });

// A refusal written for the agent, like "No deck X". Other errors stay internal.
function toolFailure(text: string) {
  return Object.assign(new Error(text), { toolFailure: true });
}

const deckUrl = (ctx: ToolContext, id: string) => `${ctx.baseUrl}/d/${id}`;

async function deckByRef(ctx: ToolContext, ref: string) {
  const rows = await listDecks(ctx.db, ctx.actor.workspaceId);
  const wanted = ref.trim().toLowerCase();
  const found =
    rows.find((row) => row.id === ref.trim()) ??
    rows.find((row) => row.title.trim().toLowerCase() === wanted);
  if (!found) throw toolFailure(`No deck "${ref}". Call list_decks.`);
  return found;
}

function slideByRef(slides: Slide[], ref: number | string) {
  const found =
    typeof ref === "number"
      ? slides[ref - 1]
      : slides.find((slide) => slide.id === ref);
  if (!found) {
    throw toolFailure(
      `No slide ${JSON.stringify(ref)}. The deck has ${plural(slides.length, "slide")}.`,
    );
  }
  return found;
}

const listed = (ctx: ToolContext, row: DeckSummary) => ({
  id: row.id,
  title: deckTitle(row.title),
  slides: row.slides,
  shared: row.shared,
  updatedAt: row.updatedAt,
  url: deckUrl(ctx, row.id),
});

const deckRef = z.string().min(1).describe("The deck id, or its exact title.");
const slideRef = z
  .union([z.number().int().min(1), z.string().min(1)])
  .describe("Slide number (1 is the first) or slide id.");
const theme = z.enum(["light", "dark"]);
const accent = z.enum(Object.keys(ACCENTS) as [keyof typeof ACCENTS]);

// Agents leave the id out of new slides; the tools give them one.
const agentSlide = z
  .discriminatedUnion(
    "kind",
    slideSchema.options.map((option) =>
      option.extend({ id: z.string().max(40).optional() }),
    ) as unknown as typeof slideSchema.options,
  )
  .describe(
    "One slide: a kind and its content. Call get_design_guide for what each kind is for.",
  );

const withId = (slide: Slide): Slide => ({
  ...slide,
  id: slide.id || slideId(),
});

/**
 * Checks the slides an agent writes. Blocking notes refuse the write. Advice notes, plus notes
 * about the whole deck, go back with the result.
 */
function review(state: DeckState, written: Slide[]) {
  const ids = new Set(written.map((slide) => slide.id));
  const notes: RuleNote[] = state.slides.flatMap((slide, at) =>
    ids.has(slide.id) ? checkSlide(slide, at + 1) : [],
  );
  const blocking = notes.filter((note) => note.level === "block");
  if (blocking.length > 0) {
    throw toolFailure(`Not saved. Fix these first:\n${formatNotes(blocking)}`);
  }
  const advice = [...notes, ...checkDeck(state.slides)];
  return advice.length === 0 ? "" : `\n\nAdvice:\n${formatNotes(advice)}`;
}

/** Runs ops on the stored deck after a dry run through the checks. */
async function change(
  ctx: ToolContext,
  deckId: string,
  build: (state: DeckState) => { ops: DeckOp[]; written: Slide[] },
) {
  const found = await findDeck(ctx.db, ctx.actor.workspaceId, deckId);
  const { ops, written } = build({ slides: found.slides, look: found.look });
  const preview = ops.reduce(applyOp, {
    slides: found.slides,
    look: found.look,
  });
  const advice = review(preview, written);
  const saved = await applyOps(
    ctx.db,
    ctx.actor.workspaceId,
    ctx.actor.userId,
    {
      deckId,
      ops,
    },
  );
  return { state: saved.state, advice };
}

function outline(slides: Slide[]) {
  return slides
    .map(
      (slide, at) =>
        `${at + 1}. ${slide.kind}${slide.appendix ? " (appendix)" : ""}: ${slideHeadline(slide)}`,
    )
    .join("\n");
}

export const tools: McpTool[] = [
  defineTool({
    name: "get_design_guide",
    title: "Get design guide",
    description:
      "How to write a deck that looks professional: story, slide kinds, charts, the ending and words to avoid. Read it before you create or change slides.",
    write: false,
    input: z.object({}),
    run: async () => ({ text: DESIGN_GUIDE }),
  }),
  defineTool({
    name: "list_decks",
    title: "List decks",
    description: "Lists the slide decks of the workspace, last changed first.",
    write: false,
    input: z.object({}),
    run: async (ctx) => {
      const rows = await listDecks(ctx.db, ctx.actor.workspaceId);
      return rows.length === 0
        ? { text: "No decks yet." }
        : {
            text: `${plural(rows.length, "deck")}.`,
            data: rows.map((row) => listed(ctx, row)),
          };
    },
  }),
  defineTool({
    name: "search_decks",
    title: "Search decks",
    description: "Finds decks whose title or slide text contains the words.",
    write: false,
    input: z.object({ query: z.string().trim().min(1).max(100) }),
    run: async (ctx, input) => {
      const rows = await searchDecks(
        ctx.db,
        ctx.actor.workspaceId,
        input.query,
      );
      return rows.length === 0
        ? { text: "No deck matches." }
        : {
            text: `${plural(rows.length, "deck")}.`,
            data: rows.map((row) => listed(ctx, row)),
          };
    },
  }),
  defineTool({
    name: "get_deck",
    title: "Get deck",
    description:
      "Returns a deck: an outline of its headlines, its look and every slide with its id, kind and content.",
    write: false,
    input: z.object({ deck: deckRef }),
    run: async (ctx, input) => {
      const row = await deckByRef(ctx, input.deck);
      const found = await findDeck(ctx.db, ctx.actor.workspaceId, row.id);
      return {
        text: `${deckTitle(found.title)}: ${plural(found.slides.length, "slide")}. Open ${deckUrl(ctx, found.id)}\n\n${outline(found.slides)}`,
        data: { id: found.id, look: found.look, slides: found.slides },
      };
    },
  }),
  defineTool({
    name: "create_deck",
    title: "Create deck",
    description:
      "Creates a deck from slides. Read get_design_guide first. Slides lays out every slide; you only give kinds and content.",
    write: true,
    input: z.object({
      title: z.string().trim().min(1).max(200),
      theme: theme.default(DEFAULT_LOOK.theme),
      accent: accent.default(DEFAULT_LOOK.accent),
      slides: z.array(agentSlide).min(1).max(100),
    }),
    run: async (ctx, input) => {
      const slides = (input.slides as Slide[]).map(withId);
      const state = {
        slides,
        look: { theme: input.theme, accent: input.accent },
      };
      const advice = review(state, slides);
      const created = await createDeck(
        ctx.db,
        ctx.actor.workspaceId,
        ctx.actor.userId,
        {
          title: input.title,
          state,
        },
      );
      return {
        text: `Created "${input.title}" with ${plural(slides.length, "slide")}. Open ${deckUrl(ctx, created.id)}${advice}`,
        data: { id: created.id, slides: slides.map((slide) => slide.id) },
      };
    },
  }),
  defineTool({
    name: "add_slides",
    title: "Add slides",
    description: "Adds slides to a deck, at the end or after a slide.",
    write: true,
    input: z.object({
      deck: deckRef,
      slides: z.array(agentSlide).min(1).max(100),
      after: slideRef.optional(),
    }),
    run: async (ctx, input) => {
      const row = await deckByRef(ctx, input.deck);
      const slides = (input.slides as Slide[]).map(withId);
      const { advice } = await change(ctx, row.id, (state) => {
        let after =
          input.after === undefined
            ? undefined
            : slideByRef(state.slides, input.after).id;
        const ops: DeckOp[] = slides.map((slide) => {
          const op: DeckOp = { type: "put", slide, after };
          after = after === undefined ? undefined : slide.id;
          return op;
        });
        return { ops, written: slides };
      });
      return {
        text: `Added ${plural(slides.length, "slide")}. Open ${deckUrl(ctx, row.id)}${advice}`,
        data: { slides: slides.map((slide) => slide.id) },
      };
    },
  }),
  defineTool({
    name: "update_slide",
    title: "Update slide",
    description:
      "Replaces one slide's content; it keeps its place and id. Send the whole slide: call get_deck, change what you need and send it back. You may change its kind.",
    write: true,
    input: z.object({ deck: deckRef, slide: slideRef, content: agentSlide }),
    run: async (ctx, input) => {
      const row = await deckByRef(ctx, input.deck);
      const { advice } = await change(ctx, row.id, (state) => {
        const current = slideByRef(state.slides, input.slide);
        const slide = { ...(input.content as Slide), id: current.id };
        return { ops: [{ type: "put", slide }], written: [slide] };
      });
      return { text: `Saved. Open ${deckUrl(ctx, row.id)}${advice}` };
    },
  }),
  defineTool({
    name: "move_slide",
    title: "Move slide",
    description: "Moves a slide to another place in the deck.",
    write: true,
    input: z.object({
      deck: deckRef,
      slide: slideRef,
      to: z.number().int().min(1).describe("The new slide number."),
    }),
    run: async (ctx, input) => {
      const row = await deckByRef(ctx, input.deck);
      const { advice } = await change(ctx, row.id, (state) => {
        const moved = slideByRef(state.slides, input.slide);
        const ids = state.slides
          .map((slide) => slide.id)
          .filter((id) => id !== moved.id);
        ids.splice(Math.min(input.to - 1, ids.length), 0, moved.id);
        return { ops: [{ type: "order", ids }], written: [] };
      });
      return { text: `Moved to slide ${input.to}.${advice}` };
    },
  }),
  defineTool({
    name: "delete_slide",
    title: "Delete slide",
    description: "Deletes a slide.",
    write: true,
    input: z.object({ deck: deckRef, slide: slideRef }),
    run: async (ctx, input) => {
      const row = await deckByRef(ctx, input.deck);
      await change(ctx, row.id, (state) => ({
        ops: [{ type: "delete", id: slideByRef(state.slides, input.slide).id }],
        written: [],
      }));
      return { text: "Deleted the slide." };
    },
  }),
  defineTool({
    name: "update_deck",
    title: "Update deck",
    description:
      "Changes a deck's title or look: theme light or dark, and one accent colour.",
    write: true,
    input: z.object({
      deck: deckRef,
      title: z.string().trim().min(1).max(200).optional(),
      theme: theme.optional(),
      accent: accent.optional(),
    }),
    run: async (ctx, input) => {
      if (!input.title && !input.theme && !input.accent)
        return fail("Give a title, theme or accent to change.");
      const row = await deckByRef(ctx, input.deck);
      if (input.theme || input.accent) {
        await change(ctx, row.id, (state) => ({
          ops: [
            {
              type: "look",
              look: {
                theme: input.theme ?? state.look.theme,
                accent: input.accent ?? state.look.accent,
              },
            },
          ],
          written: [],
        }));
      }
      if (input.title) {
        await renameDeck(
          ctx.db,
          ctx.actor.workspaceId,
          ctx.actor.userId,
          row.id,
          input.title,
        );
      }
      return { text: `Saved. Open ${deckUrl(ctx, row.id)}` };
    },
  }),
  defineTool({
    name: "delete_deck",
    title: "Delete deck",
    description: "Deletes a deck for good. Ask the person before you call it.",
    write: true,
    input: z.object({ deck: deckRef }),
    run: async (ctx, input) => {
      const row = await deckByRef(ctx, input.deck);
      await removeDeck(ctx.db, ctx.actor.workspaceId, row.id);
      return { text: `Deleted "${deckTitle(row.title)}".` };
    },
  }),
];

export function isToolFailure(error: unknown): error is Error {
  return error instanceof Error && "toolFailure" in error;
}
