import type { CSSProperties } from "react";
import { z } from "zod/v4";
import { FORMATS } from "~/features/export/formats";

// Hand edits on top of a layout: move, resize or hide one block. "all" applies to every size,
// a format id to that size only. Offsets are in cqmin, so a move looks the same in every size.

export const BLOCKS = [
  "kicker",
  "headline",
  "body",
  "cta",
  "card",
  "decor",
] as const;
export type BlockId = (typeof BLOCKS)[number];

export const BLOCK_LABELS: Record<BlockId, string> = {
  kicker: "Kicker",
  headline: "Headline",
  body: "Body",
  cta: "Button",
  card: "Card",
  decor: "Decor",
};

export const ADJUST_SCOPES = ["all", ...FORMATS.map((format) => format.id)] as [
  string,
  ...string[],
];

export const LIMITS = { offset: 80, minScale: 0.4, maxScale: 2.5 } as const;

const blockAdjustSchema = z.object({
  x: z.number().min(-LIMITS.offset).max(LIMITS.offset).default(0),
  y: z.number().min(-LIMITS.offset).max(LIMITS.offset).default(0),
  scale: z.number().min(LIMITS.minScale).max(LIMITS.maxScale).default(1),
  hidden: z.boolean().default(false),
});

export type BlockAdjust = z.output<typeof blockAdjustSchema>;

export const adjustSchema = z.partialRecord(
  z.enum(ADJUST_SCOPES),
  z.partialRecord(z.enum(BLOCKS), blockAdjustSchema),
);

export type Adjust = z.output<typeof adjustSchema>;

const NONE: BlockAdjust = { x: 0, y: 0, scale: 1, hidden: false };

function isNone(value: BlockAdjust) {
  return value.x === 0 && value.y === 0 && value.scale === 1 && !value.hidden;
}

// The size's own edit wins over the edit for all sizes.
export function blockAdjust(
  adjust: Adjust | undefined,
  formatId: string | undefined,
  block: BlockId,
): BlockAdjust {
  const own = formatId ? adjust?.[formatId]?.[block] : undefined;
  return own ?? adjust?.all?.[block] ?? NONE;
}

export function adjustStyle(value: BlockAdjust): CSSProperties {
  if (value.hidden) return { display: "none" };
  if (isNone(value)) return {};
  return {
    transform: `translate(${value.x}cqmin, ${value.y}cqmin) scale(${value.scale})`,
    transformOrigin: "left top",
  };
}

function round(value: number) {
  return Math.round(value * 10) / 10;
}

// Rounds, clamps and drops edits that change nothing, so stored specs stay small.
export function cleanAdjust(input: unknown): Adjust | undefined {
  const parsed = adjustSchema.safeParse(input);
  if (!parsed.success) return undefined;
  const result: Adjust = {};
  for (const [scope, blocks] of Object.entries(parsed.data)) {
    const kept: Partial<Record<BlockId, BlockAdjust>> = {};
    for (const [block, value] of Object.entries(blocks ?? {})) {
      const clean = {
        x: round(value.x),
        y: round(value.y),
        scale: Math.round(value.scale * 100) / 100,
        hidden: value.hidden,
      };
      // A format edit that matches nothing still overrides "all", so it stays.
      if (scope === "all" && isNone(clean)) continue;
      kept[block as BlockId] = clean;
    }
    if (Object.keys(kept).length > 0) result[scope] = kept;
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

// Sets one block's edit in one scope. Null removes it, so the block follows "all" again.
export function withBlock(
  adjust: Adjust | undefined,
  scope: string,
  block: BlockId,
  value: BlockAdjust | null,
): Adjust {
  const next: Adjust = { ...adjust };
  const blocks = { ...next[scope] };
  if (value) blocks[block] = value;
  else delete blocks[block];
  next[scope] = blocks;
  return next;
}
