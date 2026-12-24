import { z } from "zod/v4";

// The AI's whiteboard: simple shapes with coordinates, shared by the browser, the server and the
// MCP tools. board-drawing.ts draws them.

export const MAX_SHAPES = 300;

const colour = z
  .string()
  .regex(/^(#[0-9a-fA-F]{3,8}|transparent)$/)
  .describe('A hex colour like "#1e1e1e", or "transparent".');

const place = z.number().min(-20_000).max(20_000);
const size = z.number().positive().max(20_000);
const name = z.string().trim().min(1).max(40);

export const shapeSchema = z.object({
  id: name.describe(
    "Your own name for the shape. A shape with an id that exists replaces it.",
  ),
  type: z.enum(["rectangle", "ellipse", "diamond", "text", "arrow", "line"]),
  x: place.describe("Left edge."),
  y: place.describe("Top edge."),
  width: size.optional(),
  height: size.optional(),
  text: z
    .string()
    .max(1000)
    .optional()
    .describe(
      "The words of a text shape, or the label in a shape or on an arrow. Break long lines with \\n.",
    ),
  fontSize: z.number().min(8).max(200).optional(),
  strokeColor: colour.optional(),
  backgroundColor: colour.optional(),
  strokeStyle: z.enum(["solid", "dashed", "dotted"]).optional(),
  points: z
    .array(z.tuple([place, place]))
    .min(2)
    .max(50)
    .optional()
    .describe(
      "Arrow and line points, relative to x and y. Not needed with start and end.",
    ),
  start: name.optional().describe("id of the shape the arrow starts at."),
  end: name.optional().describe("id of the shape the arrow ends at."),
});

export type Shape = z.infer<typeof shapeSchema>;
