import { z } from "zod/v4";

// The whiteboard of a call. An AI in the call writes the whole board; the layout places it.
// Shared by the browser, the server and the MCP tools.

export const ITEM_MARKS = ["note", "decision", "todo", "question"] as const;

export type ItemMark = (typeof ITEM_MARKS)[number];

const heading = z.string().trim().max(80).default("");

const notesBlock = z.object({
  kind: z.literal("notes"),
  heading,
  items: z
    .array(
      z.object({
        text: z.string().trim().min(1).max(200),
        mark: z
          .enum(ITEM_MARKS)
          .default("note")
          .describe("decision: agreed. todo: someone does it. question: open."),
        who: z
          .string()
          .trim()
          .max(60)
          .optional()
          .describe("The person it belongs to, mostly for a todo."),
      }),
    )
    .min(1)
    .max(12),
});

const flowBlock = z
  .object({
    kind: z.literal("flow"),
    heading,
    nodes: z
      .array(
        z.object({
          id: z.string().trim().min(1).max(40),
          text: z.string().trim().min(1).max(60),
        }),
      )
      .min(2)
      .max(16),
    links: z
      .array(
        z.object({
          from: z.string().trim().max(40),
          to: z.string().trim().max(40),
          label: z.string().trim().max(30).optional(),
        }),
      )
      .max(32)
      .default([]),
  })
  .refine(
    (flow) =>
      new Set(flow.nodes.map((node) => node.id)).size === flow.nodes.length,
    { message: "Give each flow node its own id." },
  )
  .refine(
    (flow) => {
      const ids = new Set(flow.nodes.map((node) => node.id));
      return flow.links.every((link) => ids.has(link.from) && ids.has(link.to));
    },
    { message: "A flow link points at a node id that does not exist." },
  );

const tableBlock = z
  .object({
    kind: z.literal("table"),
    heading,
    columns: z.array(z.string().trim().max(40)).min(2).max(5),
    rows: z
      .array(z.array(z.string().trim().max(80)))
      .min(1)
      .max(10),
  })
  .refine(
    (table) => table.rows.every((row) => row.length === table.columns.length),
    { message: "Each table row needs one cell per column." },
  );

export const boardSchema = z.object({
  title: z.string().trim().max(100).default(""),
  blocks: z.array(z.union([notesBlock, flowBlock, tableBlock])).max(10),
});

export type Board = z.infer<typeof boardSchema>;
export type BoardBlock = Board["blocks"][number];
export type NotesBlock = Extract<BoardBlock, { kind: "notes" }>;
export type FlowBlock = Extract<BoardBlock, { kind: "flow" }>;
export type TableBlock = Extract<BoardBlock, { kind: "table" }>;

export const EMPTY_BOARD: Board = { title: "", blocks: [] };
