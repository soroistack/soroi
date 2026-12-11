import type { SceneElement } from "~/features/decks/scene";
import type { DeckSummary } from "~/features/decks/server/service";
import type { AgentElement } from "~/features/mcp/server/slide-content";
import type { DbOrTx } from "~/platform/db";
import { generateKeyBetween } from "fractional-indexing";
import { z } from "zod/v4";
import {
  bump,
  deckTitle,
  lastIndex,
  newFrame,
  nextSlidePosition,
  slideElements,
  slideFrames,
  tombstone,
} from "~/features/decks/scene";
import {
  changeScene,
  createDeck,
  findDeck,
  listDecks,
  removeDeck,
  renameDeck,
  searchDecks,
} from "~/features/decks/server/service";
import {
  agentElement,
  readSlide,
  toSkeletons,
} from "~/features/mcp/server/slide-content";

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

// A deck by id, or by title (newest first when two decks share a title).
async function deckByRef(ctx: ToolContext, ref: string) {
  const rows = await listDecks(ctx.db, ctx.actor.workspaceId);
  const wanted = ref.trim().toLowerCase();
  const found =
    rows.find((row) => row.id === ref.trim()) ??
    rows.find((row) => row.title.trim().toLowerCase() === wanted);
  if (!found) throw toolFailure(`No deck "${ref}". Call list_decks.`);
  return found;
}

// A slide by number (1 is the first), frame id, or exact name.
function slideByRef(frames: SceneElement[], ref: number | string) {
  const found =
    typeof ref === "number"
      ? frames[ref - 1]
      : (frames.find((frame) => frame.id === ref) ??
        frames.find(
          (frame) =>
            String(frame.name ?? "").toLowerCase() === ref.toLowerCase(),
        ));
  if (!found) {
    throw toolFailure(
      `No slide ${JSON.stringify(ref)}. The deck has ${plural(frames.length, "slide")}.`,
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
  .describe("Slide number (1 is the first), slide id, or slide name.");
const slideInput = z.object({
  name: z
    .string()
    .trim()
    .max(100)
    .optional()
    .describe(
      "Shown above the slide in the editor. Not shown when presenting.",
    ),
  elements: z.array(agentElement).max(300).default([]),
});

type SlideInput = { name?: string; elements: AgentElement[] };

/** Adds slides after `after` (a frame id) or at the end. */
function addSlides(
  scene: { elements: SceneElement[]; slideOrder: string[] },
  slides: SlideInput[],
  after?: string,
) {
  let elements = scene.elements;
  const added: string[] = [];
  for (const slide of slides) {
    const at = nextSlidePosition(elements);
    const frames = elements.filter((element) => element.type === "frame");
    const frame = newFrame({
      ...at,
      name: slide.name || `Slide ${frames.length + 1}`,
      index: generateKeyBetween(lastIndex(elements), null),
    });
    elements = [...elements, frame];
    elements = [...elements, ...toSkeletons(slide.elements, frame, elements)];
    added.push(frame.id);
  }
  const order = [...scene.slideOrder];
  const cut = after ? order.indexOf(after) + 1 : order.length;
  order.splice(cut === 0 ? order.length : cut, 0, ...added);
  return { elements, slideOrder: order, added };
}

const DESIGN_HINT =
  "Clean slides: one idea per slide, 120 px margins, title fontSize 80 to 110, body 40 to 56, at most 5 short lines. Use whitespace, few colours (#1e1e1e text, one accent like #1971c2 or #e8590c, soft fills like #a5d8ff, #b2f2bb, #ffec99). No borders around text, no clip art.";

export const tools: McpTool[] = [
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
      "Returns a deck's slides in order. Each slide has its id, name and elements, with x and y inside the 1920x1080 slide. Images show as type image and cannot be changed here.",
    write: false,
    input: z.object({ deck: deckRef }),
    run: async (ctx, input) => {
      const row = await deckByRef(ctx, input.deck);
      const full = await findDeck(ctx.db, ctx.actor.workspaceId, row.id);
      const frames = slideFrames(full.elements, full.slideOrder);
      return {
        text: `${deckTitle(full.title)}: ${plural(frames.length, "slide")}. Open ${deckUrl(ctx, full.id)}`,
        data: {
          id: full.id,
          url: deckUrl(ctx, full.id),
          slides: frames.map((frame, at) => ({
            slide: at + 1,
            id: frame.id,
            name: frame.name ?? "",
            width: Math.round(frame.width ?? 0),
            height: Math.round(frame.height ?? 0),
            elements: readSlide(full.elements, frame),
          })),
        },
      };
    },
  }),
  defineTool({
    name: "create_deck",
    title: "Create deck",
    description: `Creates a deck. Each slide is 1920x1080 with elements placed inside it. ${DESIGN_HINT}`,
    write: true,
    input: z.object({
      title: z.string().trim().min(1).max(200),
      slides: z.array(slideInput).max(100).default([]),
    }),
    run: async (ctx, input) => {
      const created = await createDeck(
        ctx.db,
        ctx.actor.workspaceId,
        ctx.actor.userId,
        { title: input.title },
      );
      if (input.slides.length > 0) {
        await changeScene(
          ctx.db,
          ctx.actor.workspaceId,
          ctx.actor.userId,
          created.id,
          (scene) => {
            // The new deck's empty first slide takes the first slide's content.
            const [first, ...rest] = input.slides as SlideInput[];
            const frame = scene.elements[0]!;
            const named = { ...frame, name: first!.name || "Slide 1" };
            const elements = [
              named,
              ...toSkeletons(first!.elements, named, [named]),
            ];
            return addSlides({ elements, slideOrder: [frame.id] }, rest);
          },
        );
      }
      return {
        text: `Created "${input.title}". Open ${deckUrl(ctx, created.id)}`,
        data: { id: created.id },
      };
    },
  }),
  defineTool({
    name: "add_slides",
    title: "Add slides",
    description: `Adds slides to a deck, at the end or after a slide. ${DESIGN_HINT}`,
    write: true,
    input: z.object({
      deck: deckRef,
      slides: z.array(slideInput).min(1).max(100),
      after: slideRef.optional(),
    }),
    run: async (ctx, input) => {
      const row = await deckByRef(ctx, input.deck);
      let added = 0;
      await changeScene(
        ctx.db,
        ctx.actor.workspaceId,
        ctx.actor.userId,
        row.id,
        (scene) => {
          const after =
            input.after === undefined
              ? undefined
              : slideByRef(
                  slideFrames(scene.elements, scene.slideOrder),
                  input.after,
                ).id;
          const next = addSlides(scene, input.slides as SlideInput[], after);
          added = next.added.length;
          return next;
        },
      );
      return {
        text: `Added ${plural(added, "slide")}. Open ${deckUrl(ctx, row.id)}`,
      };
    },
  }),
  defineTool({
    name: "update_slide",
    title: "Update slide",
    description:
      "Renames a slide or replaces its content. elements replaces everything on the slide; to change one thing, call get_deck, edit that element and send all elements back. Images on the slide stay.",
    write: true,
    input: z.object({
      deck: deckRef,
      slide: slideRef,
      name: z.string().trim().max(100).optional(),
      elements: z.array(agentElement).max(300).optional(),
    }),
    run: async (ctx, input) => {
      if (input.name === undefined && input.elements === undefined)
        return fail("Give a name or elements to change.");
      const row = await deckByRef(ctx, input.deck);
      await changeScene(
        ctx.db,
        ctx.actor.workspaceId,
        ctx.actor.userId,
        row.id,
        (scene) => {
          const frame = slideByRef(
            slideFrames(scene.elements, scene.slideOrder),
            input.slide,
          );
          const renamed =
            input.name === undefined
              ? frame
              : { ...bump(frame), name: input.name };
          const gone = new Set(
            input.elements === undefined
              ? []
              : slideElements(scene.elements, frame.id)
                  .filter((element) => element.type !== "image")
                  .map((element) => element.id),
          );
          let elements = scene.elements.map((element) =>
            element.id === frame.id
              ? renamed
              : gone.has(element.id)
                ? tombstone(element)
                : element,
          );
          if (input.elements) {
            elements = [
              ...elements,
              ...toSkeletons(input.elements, renamed, elements),
            ];
          }
          return { elements, slideOrder: scene.slideOrder };
        },
      );
      return { text: `Saved. Open ${deckUrl(ctx, row.id)}` };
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
      await changeScene(
        ctx.db,
        ctx.actor.workspaceId,
        ctx.actor.userId,
        row.id,
        (scene) => {
          const frames = slideFrames(scene.elements, scene.slideOrder);
          const frame = slideByRef(frames, input.slide);
          const order = frames
            .map((item) => item.id)
            .filter((id) => id !== frame.id);
          order.splice(Math.min(input.to - 1, order.length), 0, frame.id);
          return { elements: scene.elements, slideOrder: order };
        },
      );
      return { text: `Moved to slide ${input.to}.` };
    },
  }),
  defineTool({
    name: "delete_slide",
    title: "Delete slide",
    description: "Deletes a slide and everything on it.",
    write: true,
    input: z.object({ deck: deckRef, slide: slideRef }),
    run: async (ctx, input) => {
      const row = await deckByRef(ctx, input.deck);
      await changeScene(
        ctx.db,
        ctx.actor.workspaceId,
        ctx.actor.userId,
        row.id,
        (scene) => {
          const frame = slideByRef(
            slideFrames(scene.elements, scene.slideOrder),
            input.slide,
          );
          const gone = new Set([
            frame.id,
            ...slideElements(scene.elements, frame.id).map((item) => item.id),
          ]);
          return {
            elements: scene.elements.map((element) =>
              gone.has(element.id) ? tombstone(element) : element,
            ),
            slideOrder: scene.slideOrder.filter((id) => id !== frame.id),
          };
        },
      );
      return { text: "Deleted the slide." };
    },
  }),
  defineTool({
    name: "rename_deck",
    title: "Rename deck",
    description: "Changes a deck's title.",
    write: true,
    input: z.object({
      deck: deckRef,
      title: z.string().trim().min(1).max(200),
    }),
    run: async (ctx, input) => {
      const row = await deckByRef(ctx, input.deck);
      await renameDeck(
        ctx.db,
        ctx.actor.workspaceId,
        ctx.actor.userId,
        row.id,
        input.title,
      );
      return { text: `Renamed to "${input.title}".` };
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
