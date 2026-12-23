import type { McpActor } from "~/features/mcp/server/mcp-actor";
import type { Access } from "~/features/prototypes/prototypes";
import type { DbOrTx } from "~/platform/db";
import { z } from "zod/v4";
import { waitSeconds } from "~/features/mcp/server/rate-limit";
import {
  composeDesignRules,
  RULE_TOPICS,
} from "~/features/middleware/design-rules";
import harness from "~/features/middleware/preview-harness.html?raw";
import {
  briefSchema,
  canEdit,
  codeSchema,
  componentNameSchema,
  heightSchema,
  MAX_COMPONENTS,
  MAX_SCREENS,
  noteSchema,
  screenNameSchema,
  sectionSchema,
  stylesSchema,
  titleSchema,
  widthSchema,
} from "~/features/prototypes/prototypes";
import { pushErrors } from "~/features/prototypes/server/push-check";
import {
  accessTo,
  applyPush,
  createPrototype,
  getBoard,
  listPrototypes,
} from "~/features/prototypes/server/service";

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
  return tool;
}

const boardField = z.uuid().describe("The board id.");

function who(ctx: ToolContext) {
  return { userId: ctx.actor.userId, workspaceId: ctx.actor.workspaceId };
}

function boardUrl(ctx: ToolContext, id: string) {
  return `${ctx.baseUrl}/p/${id}`;
}

const notFound: ToolOutput = {
  isError: true,
  text: "No board with that id, or you have no access to it. Call list_boards.",
};

const viewOnly: ToolOutput = {
  isError: true,
  text: "This board was shared with view access only. Ask its owner for an edit link, or push a board of your own.",
};

function accessText(access: Access) {
  return access === "owner" ? "workspace" : `shared, ${access}`;
}

function limited(ctx: ToolContext, kind: "read" | "write"): ToolOutput | null {
  const wait = waitSeconds(ctx.actor.userId, kind);
  if (wait === 0) return null;
  return {
    isError: true,
    text:
      kind === "write"
        ? `Too many pushes. Finish the design locally with the preview harness and push the whole board once. Try again in ${wait} seconds.`
        : `Too many reads. Keep the board in local files and read it again in ${wait} seconds.`,
  };
}

const screenInput = z.object({
  name: screenNameSchema.describe(
    'The screen\'s name on the board, like "Home" or "Checkout, empty cart". Pushing an existing name replaces that screen.',
  ),
  code: codeSchema.describe(
    "A React module in TSX with a default export. Style with Tailwind classes. Import react and the board's components only.",
  ),
  note: noteSchema.optional().describe("One line on what the screen shows."),
  section: sectionSchema
    .optional()
    .describe(
      'Screens with the same section sit in one row, like "Onboarding" or "Phone". Default: no section.',
    ),
  width: widthSchema
    .optional()
    .describe(
      "Frame width in px: 1440 desktop (default), 768 tablet, 390 phone.",
    ),
  height: heightSchema
    .nullable()
    .optional()
    .describe(
      "Fixed frame height in px, like 844 for a phone screen. Null or left out: as tall as the content.",
    ),
});

const componentInput = z.object({
  name: componentNameSchema.describe(
    'File name without extension, like "Button". Screens import it as "./components/Button" or all at once from "./components".',
  ),
  code: codeSchema.describe(
    "A React module in TSX that exports the component.",
  ),
});

export const tools: McpTool[] = [
  defineTool({
    name: "get_design_rules",
    title: "Get design rules",
    description:
      "How Soroi Design boards work (React + Tailwind screens, local work, one push) and the design quality rules. Call it once before you design. Pass a topic to read one reference file.",
    write: false,
    input: z.object({
      topic: z
        .enum(Object.keys(RULE_TOPICS) as [keyof typeof RULE_TOPICS])
        .optional(),
    }),
    async run(_ctx, input) {
      return { text: composeDesignRules({ topic: input.topic }) };
    },
  }),

  defineTool({
    name: "get_preview_harness",
    title: "Get the local preview harness",
    description:
      "A preview.html file for the local board folder. It renders the screens like Soroi Design does, so you can check and screenshot them before you push. Save it next to board.json.",
    write: false,
    input: z.object({}),
    async run() {
      return { text: harness };
    },
  }),

  defineTool({
    name: "list_boards",
    title: "List boards",
    description:
      "The boards of this workspace and the ones shared with this person, with their screen names (no code).",
    write: false,
    input: z.object({}),
    async run(ctx) {
      const { own, shared } = await listPrototypes(ctx.db, who(ctx));
      const rows = [...own, ...shared].map((row) => ({
        id: row.id,
        title: row.title,
        version: row.version,
        access: accessText(row.access),
        url: boardUrl(ctx, row.id),
        screens: row.screens.map((item) => item.name),
      }));
      return {
        text:
          rows.length === 0
            ? "No boards yet. Design one locally, then push it with push_board."
            : `${rows.length} boards.`,
        data: rows,
      };
    },
  }),

  defineTool({
    name: "get_board",
    title: "Get a board",
    description:
      "A whole board in one read: title, brief, styles, every component and every screen with its code. Write it to local files, work there, and push the changes once with push_board.",
    write: false,
    input: z.object({ board: boardField }),
    async run(ctx, input) {
      const stop = limited(ctx, "read");
      if (stop) return stop;
      const found = await accessTo(ctx.db, input.board, who(ctx));
      if (!found) return notFound;
      const { screens, components } = await getBoard(ctx.db, input.board);
      return {
        text: `${found.prototype.title}: version ${found.prototype.version}, ${screens.length} screens, ${components.length} components.`,
        data: {
          id: found.prototype.id,
          title: found.prototype.title,
          brief: found.prototype.brief,
          version: found.prototype.version,
          access: accessText(found.access),
          url: boardUrl(ctx, found.prototype.id),
          styles: found.prototype.styles,
          components,
          screens: screens.map((item) => ({
            name: item.name,
            note: item.note,
            section: item.section,
            width: item.width,
            height: item.height,
            code: item.code,
          })),
        },
      };
    },
  }),

  defineTool({
    name: "push_board",
    title: "Push a board",
    description: `Uploads a finished board in one call: creates it when you leave out "board", else changes it. Screens and components are matched by name; the ones you leave out stay as they are. Push when the design is done locally, not after every small change: pushes are rate limited. Up to ${MAX_SCREENS} screens and ${MAX_COMPONENTS} components per board. Give the person the URL afterwards.`,
    write: true,
    input: z.object({
      board: boardField
        .optional()
        .describe("The board to change. Leave out to create a new board."),
      base_version: z
        .number()
        .int()
        .optional()
        .describe(
          "The board version from get_board or your last push. The push fails if someone pushed in between.",
        ),
      title: titleSchema
        .optional()
        .describe('Needed for a new board, like "Kalda bakery site".'),
      brief: briefSchema
        .optional()
        .describe("What the person asked for, in their words."),
      styles: stylesSchema
        .optional()
        .describe(
          "Tailwind v4 CSS for every screen: @theme tokens (colors, fonts), @import url() of web fonts, base styles. Replaces the old styles.",
        ),
      components: z.array(componentInput).max(MAX_COMPONENTS).default([]),
      remove_components: z.array(componentNameSchema).default([]),
      screens: z.array(screenInput).max(MAX_SCREENS).default([]),
      remove_screens: z.array(screenNameSchema).default([]),
      screen_order: z
        .array(screenNameSchema)
        .optional()
        .describe(
          "Screen names in board order. Names left out keep their place after these.",
        ),
    }),
    async run(ctx, input) {
      const stop = limited(ctx, "write");
      if (stop) return stop;
      const push = {
        title: input.title,
        brief: input.brief,
        styles: input.styles,
        components: input.components,
        removeComponents: input.remove_components,
        screens: input.screens,
        removeScreens: input.remove_screens,
        screenOrder: input.screen_order,
      };

      let current = { components: [] as string[], screens: [] as string[] };
      if (input.board) {
        const found = await accessTo(ctx.db, input.board, who(ctx));
        if (!found) return notFound;
        if (!canEdit(found.access)) return viewOnly;
        if (
          input.base_version !== undefined &&
          input.base_version !== found.prototype.version
        )
          return {
            isError: true,
            text: `Someone pushed to this board after version ${input.base_version} (it is at ${found.prototype.version} now). Call get_board, merge your changes into the new files and push again.`,
          };
        const board = await getBoard(ctx.db, input.board);
        current = {
          components: board.components.map((item) => item.name),
          screens: board.screens.map((item) => item.name),
        };
      } else if (!input.title) {
        return {
          isError: true,
          text: 'A new board needs a title. Or pass "board" to change an existing one.',
        };
      }

      const errors = pushErrors(push, current);
      if (errors.length > 0)
        return {
          isError: true,
          text: `Nothing was saved. Fix these locally, then push again:\n\n- ${errors.join("\n- ")}`,
        };

      const boardId =
        input.board ??
        (
          await createPrototype(
            ctx.db,
            { title: input.title!, brief: input.brief ?? "" },
            ctx.actor.userId,
            ctx.actor.workspaceId,
          )
        ).id;
      await applyPush(ctx.db, boardId, push, {
        userId: ctx.actor.userId,
        via: ctx.actor.clientName,
      });
      const after = await accessTo(ctx.db, boardId, who(ctx));
      const url = boardUrl(ctx, boardId);
      return {
        text: `${input.board ? "Pushed to" : "Made"} "${after?.prototype.title}": ${url}`,
        data: { id: boardId, version: after?.prototype.version, url },
      };
    },
  }),
];
