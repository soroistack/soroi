import type { SceneElement } from "~/features/decks/scene";
import { generateNKeysBetween } from "fractional-indexing";
import { z } from "zod/v4";
import {
  elementId,
  lastIndex,
  nonce,
  slideElements,
} from "~/features/decks/scene";

// What an agent writes and reads: simple shapes with coordinates inside one 1920x1080 slide.
// The server stores them as Excalidraw element skeletons. The browser measures the text
// and turns them into full elements (`hydrate-skeletons.ts`).

const color = z
  .string()
  .regex(/^(#[0-9a-fA-F]{3,8}|transparent)$/)
  .describe('A hex colour like "#1e1e1e", or "transparent".');

// Excalidraw's FONT_FAMILY ids.
const FONTS = { hand: 5, normal: 6, code: 8 } as const;
const FONT_NAMES = Object.fromEntries(
  Object.entries(FONTS).map(([name, id]) => [id, name]),
) as Record<number, keyof typeof FONTS>;

export const agentElement = z.object({
  ref: z
    .string()
    .max(40)
    .optional()
    .describe("A name for this element, so an arrow can point at it."),
  type: z.enum(["rectangle", "ellipse", "diamond", "text", "arrow", "line"]),
  x: z.number().describe("Left edge inside the slide, 0 to 1920."),
  y: z.number().describe("Top edge inside the slide, 0 to 1080."),
  width: z.number().positive().max(20_000).optional(),
  height: z.number().positive().max(20_000).optional(),
  text: z
    .string()
    .max(5000)
    .optional()
    .describe(
      "The words of a text element, or the label inside a shape or on an arrow. Break long lines with \\n.",
    ),
  fontSize: z.number().min(8).max(400).optional(),
  font: z
    .enum(["hand", "normal", "code"])
    .optional()
    .describe("hand is the Excalidraw hand-drawn font (default)."),
  textAlign: z.enum(["left", "center", "right"]).optional(),
  strokeColor: color.optional(),
  backgroundColor: color.optional(),
  fillStyle: z.enum(["solid", "hachure", "cross-hatch"]).optional(),
  strokeWidth: z.number().min(0.5).max(16).optional(),
  strokeStyle: z.enum(["solid", "dashed", "dotted"]).optional(),
  roughness: z
    .number()
    .int()
    .min(0)
    .max(2)
    .optional()
    .describe("0 clean lines, 1 hand-drawn (default), 2 sketchy."),
  rounded: z.boolean().optional().describe("Round corners. Default true."),
  opacity: z.number().int().min(0).max(100).optional(),
  points: z
    .array(z.tuple([z.number(), z.number()]))
    .min(2)
    .max(200)
    .optional()
    .describe(
      "Arrow and line points, relative to x and y. Default: one straight segment of width and height.",
    ),
  start: z
    .string()
    .optional()
    .describe("ref of the element the arrow starts at."),
  end: z.string().optional().describe("ref of the element the arrow ends at."),
  startArrowhead: z
    .enum(["arrow", "triangle", "dot", "bar", "none"])
    .optional(),
  endArrowhead: z.enum(["arrow", "triangle", "dot", "bar", "none"]).optional(),
});

export type AgentElement = z.infer<typeof agentElement>;

function defined<T extends Record<string, unknown>>(value: T) {
  return Object.fromEntries(
    Object.entries(value).filter(([, item]) => item !== undefined),
  );
}

/** Agent elements to skeletons inside `frame`, drawn above everything in `scene`. */
export function toSkeletons(
  items: AgentElement[],
  frame: SceneElement,
  scene: SceneElement[],
): SceneElement[] {
  const ids = new Map<string, string>();
  for (const item of items) if (item.ref) ids.set(item.ref, elementId());
  const indexes = generateNKeysBetween(lastIndex(scene), null, items.length);
  const now = Date.now();
  return items.map((item, at) => {
    const id = (item.ref && ids.get(item.ref)) || elementId();
    const fontFamily = item.font ? FONTS[item.font] : undefined;
    const linear = item.type === "arrow" || item.type === "line";
    const points =
      item.points ??
      (linear
        ? [
            [0, 0],
            [item.width ?? 300, item.height ?? 0],
          ]
        : undefined);
    const box = points
      ? {
          width:
            Math.max(...points.map((p) => p[0])) -
            Math.min(...points.map((p) => p[0])),
          height:
            Math.max(...points.map((p) => p[1])) -
            Math.min(...points.map((p) => p[1])),
        }
      : {};
    const rounded = item.rounded ?? true;
    const style = defined({
      strokeColor: item.strokeColor,
      backgroundColor: item.backgroundColor,
      fillStyle: item.fillStyle,
      strokeWidth: item.strokeWidth,
      strokeStyle: item.strokeStyle,
      roughness: item.roughness,
      opacity: item.opacity,
    });
    const base: SceneElement = {
      id,
      type: item.type,
      x: frame.x + item.x,
      y: frame.y + item.y,
      frameId: frame.id,
      index: indexes[at]!,
      version: 1,
      versionNonce: nonce(),
      isDeleted: false,
      updated: now,
      ...style,
    };
    if (item.type === "text") {
      return {
        ...base,
        ...defined({
          fontSize: item.fontSize,
          fontFamily,
          textAlign: item.textAlign,
        }),
        text: item.text ?? "",
      };
    }
    const label = item.text
      ? {
          label: defined({
            text: item.text,
            fontSize: item.fontSize,
            fontFamily,
            textAlign: item.textAlign,
            strokeColor: item.strokeColor,
          }),
        }
      : {};
    if (linear) {
      const start = item.start ? ids.get(item.start) : undefined;
      const end = item.end ? ids.get(item.end) : undefined;
      return {
        ...base,
        ...box,
        ...label,
        points,
        roundness: rounded && item.type === "arrow" ? { type: 2 } : null,
        ...defined({
          start: start ? { id: start } : undefined,
          end: end ? { id: end } : undefined,
          startArrowhead:
            item.startArrowhead === "none" ? null : item.startArrowhead,
          endArrowhead: item.endArrowhead === "none" ? null : item.endArrowhead,
        }),
      };
    }
    return {
      ...base,
      width: item.width ?? 320,
      height: item.height ?? 160,
      roundness: rounded && item.type !== "ellipse" ? { type: 3 } : null,
      ...label,
    };
  });
}

const round = (value: unknown) =>
  typeof value === "number" ? Math.round(value) : undefined;

/** One slide as the agent reads it: the same shape it writes, plus element ids. */
export function readSlide(scene: SceneElement[], frame: SceneElement) {
  const elements = slideElements(scene, frame.id);
  const labels = new Map(
    elements
      .filter((element) => element.containerId)
      .map((element) => [element.containerId!, element.text]),
  );
  return elements
    .filter((element) => !element.containerId)
    .map((element) => {
      const skeletonLabel = (element.label as { text?: string } | undefined)
        ?.text;
      const binding = (key: "start" | "end") => {
        const full = element[`${key}Binding`] as
          | { elementId?: string }
          | null
          | undefined;
        const skeleton = element[key] as { id?: string } | undefined;
        return full?.elementId ?? skeleton?.id;
      };
      // The id goes out as ref, so the agent can send the element back as it is.
      return defined({
        ref: element.id,
        type: element.type,
        x: round(element.x - frame.x),
        y: round(element.y - frame.y),
        width: round(element.width),
        height: round(element.height),
        text:
          element.type === "text"
            ? element.text
            : (labels.get(element.id) ?? skeletonLabel),
        fontSize: round(element.fontSize),
        font:
          typeof element.fontFamily === "number"
            ? FONT_NAMES[element.fontFamily]
            : undefined,
        strokeColor: element.strokeColor,
        backgroundColor:
          element.backgroundColor === "transparent"
            ? undefined
            : element.backgroundColor,
        points: Array.isArray(element.points)
          ? (element.points as number[][]).map((p) => p.map(Math.round))
          : undefined,
        start: binding("start"),
        end: binding("end"),
      });
    });
}
